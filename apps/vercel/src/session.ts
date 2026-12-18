import { ApiError, createHttpApi, type VercelApi } from "./api.ts"
import { type AuthHost, findTeamId, findToken, storeToken } from "./auth.ts"
import { CARD_INTERVAL_MS, createDataClock, type DataClock } from "./clocks.ts"
import { isInFlight } from "./format.ts"
import type { AppState, DeploymentSummary, OverviewData, ProjectRow } from "./types.ts"

/** @experimental */
interface SessionOptions extends AuthHost {
  api?: VercelApi
  fetch?: typeof fetch
  now?: () => number
  cardIntervalMs?: number
  onRedraw?: () => void
}

function emptyAnalytics() {
  return { visitors: null as number | null, pageviews: null as number | null, error: "" }
}

function emptyObservability() {
  return { errors: null as number | null, error: "" }
}

function emptyDomains() {
  return { names: [] as string[], error: "" }
}

function emptyState(): AppState {
  return {
    screen: "login",
    tokenInput: "",
    loginError: "",
    loginBusy: false,
    user: null,
    teamId: null,
    teamName: "",
    projects: [],
    projectsError: "",
    projectsLoading: false,
    query: "",
    highlightedProject: "",
    overview: null,
    overviewLoading: false,
    menuOpen: false,
    notice: "",
  }
}

function noticeTimer(session: Session, message: string) {
  session.state.notice = message
  session.redraw()
  if (session.noticeId) {
    clearTimeout(session.noticeId)
  }
  session.noticeId = setTimeout(() => {
    session.state.notice = ""
    session.noticeId = null
    session.redraw()
  }, 2500)
  if (session.noticeId && typeof session.noticeId === "object" && "unref" in session.noticeId) {
    session.noticeId.unref()
  }
}

/** @experimental */
interface Session {
  state: AppState
  options: SessionOptions
  api: VercelApi | null
  token: string
  tokenSource: string
  clock: DataClock
  watchAbort: AbortController | null
  noticeId: ReturnType<typeof setTimeout> | null
  loginWork: Promise<void> | null
  generation: number
  redraw: () => void
  bootstrap: () => Promise<void>
  submitLogin: () => Promise<void>
  loadProjects: () => Promise<void>
  openProject: (id: string) => Promise<void>
  backToProjects: () => void
  refreshCards: () => Promise<void>
  copyProductionUrl: (copy: (value: string) => void) => void
  runMenuAction: (action: string, copy: (value: string) => void) => void
  attach: (redraw: () => void) => void
  stop: () => void
}

function connectApi(session: Session, token: string, teamId: string | null) {
  session.token = token
  session.api =
    session.options.api ??
    createHttpApi({
      token,
      teamId,
      fetch: session.options.fetch,
      now: session.options.now,
    })
}

async function afterLogin(session: Session, token: string) {
  const teamId = findTeamId(session.options)
  connectApi(session, token, teamId)
  const api = session.api
  if (!api) {
    throw new ApiError("No API client", 500)
  }
  const user = await api.user()
  session.state.user = user
  session.state.teamId = teamId || user.defaultTeamId
  if (session.state.teamId && session.state.teamId !== teamId) {
    connectApi(session, token, session.state.teamId)
  }
  if (session.state.teamId && session.api) {
    session.state.teamName = await session.api.teamName(session.state.teamId)
  }
  await loadProjects(session)
}

async function loadProjects(session: Session) {
  const api = session.api
  if (!api) {
    return
  }
  const generation = ++session.generation
  session.state.projectsLoading = true
  session.state.projectsError = ""
  session.redraw()
  try {
    const projects = await api.projects()
    if (generation !== session.generation) {
      return
    }
    session.state.projects = projects
    session.state.projectsLoading = false
    session.state.screen = "projects"
    if (!session.state.highlightedProject && projects[0]) {
      session.state.highlightedProject = projects[0].id
    }
    session.clock.start()
    session.redraw()
  } catch (error) {
    if (generation !== session.generation) {
      return
    }
    session.state.projectsLoading = false
    session.state.projectsError = error instanceof Error ? error.message : String(error)
    if (error instanceof ApiError && error.status === 401) {
      session.api = null
      session.token = ""
      session.state.screen = "login"
      session.state.loginError = "That token was rejected. Paste a current access token."
    }
    session.redraw()
  }
}

function stopWatch(session: Session) {
  if (session.watchAbort) {
    session.watchAbort.abort()
    session.watchAbort = null
  }
}

function applyProduction(session: Session, deployment: DeploymentSummary) {
  const overview = session.state.overview
  if (!overview) {
    return
  }
  overview.production = deployment
  overview.productionError = ""
  const project = session.state.projects.find((row) => row.id === overview.project.id)
  if (project) {
    project.production = deployment
    if (project.checks[0]?.id === deployment.id) {
      project.checks[0] = { id: deployment.id, readyState: deployment.readyState }
    }
  }
  session.redraw()
}

function watchIfNeeded(session: Session) {
  stopWatch(session)
  const overview = session.state.overview
  const api = session.api
  const production = overview?.production
  if (!api || !overview || !production || !isInFlight(production.readyState)) {
    return
  }
  const abort = new AbortController()
  session.watchAbort = abort
  api.watchProduction(
    production.id,
    {
      onUpdate: (deployment) => {
        if (abort.signal.aborted) {
          return
        }
        applyProduction(session, deployment)
      },
      onError: (message) => {
        if (abort.signal.aborted || !session.state.overview) {
          return
        }
        session.state.overview.productionError = message
        session.redraw()
      },
    },
    abort.signal,
  )
}

async function loadOverview(session: Session, project: ProjectRow) {
  const api = session.api
  if (!api) {
    return
  }
  const generation = ++session.generation
  const overview: OverviewData = {
    project,
    production: project.production,
    productionError: "",
    analytics: emptyAnalytics(),
    observability: emptyObservability(),
    domains: emptyDomains(),
  }
  session.state.overview = overview
  session.state.overviewLoading = true
  session.state.screen = "overview"
  session.state.menuOpen = false
  session.redraw()
  watchIfNeeded(session)

  const cards = Promise.all([
    api.production(project.id).then(
      (production) => {
        if (generation !== session.generation || !session.state.overview) {
          return
        }
        if (production) {
          applyProduction(session, production)
          watchIfNeeded(session)
        }
      },
      (error: unknown) => {
        if (generation !== session.generation || !session.state.overview) {
          return
        }
        session.state.overview.productionError =
          error instanceof Error ? error.message : String(error)
      },
    ),
    api.analytics(project.id).then(
      (data) => {
        if (generation !== session.generation || !session.state.overview) {
          return
        }
        session.state.overview.analytics = { ...data, error: "" }
      },
      (error: unknown) => {
        if (generation !== session.generation || !session.state.overview) {
          return
        }
        session.state.overview.analytics.error =
          error instanceof Error ? error.message : String(error)
      },
    ),
    api.observability(project.id).then(
      (data) => {
        if (generation !== session.generation || !session.state.overview) {
          return
        }
        session.state.overview.observability = { ...data, error: "" }
      },
      (error: unknown) => {
        if (generation !== session.generation || !session.state.overview) {
          return
        }
        session.state.overview.observability.error =
          error instanceof Error ? error.message : String(error)
      },
    ),
    api.domains(project.id).then(
      (names) => {
        if (generation !== session.generation || !session.state.overview) {
          return
        }
        session.state.overview.domains = { names, error: "" }
      },
      (error: unknown) => {
        if (generation !== session.generation || !session.state.overview) {
          return
        }
        session.state.overview.domains.error =
          error instanceof Error ? error.message : String(error)
      },
    ),
  ])

  await cards
  if (generation !== session.generation) {
    return
  }
  session.state.overviewLoading = false
  session.redraw()
}

async function refreshCards(session: Session) {
  if (session.state.screen === "login" || session.state.loginBusy) {
    return
  }
  if (session.state.screen === "overview" && session.state.overview) {
    await loadOverview(session, session.state.overview.project)
    return
  }
  if (session.state.screen === "projects") {
    await loadProjects(session)
  }
}

/**
 * App state, API, and the two clocks. Views only paint.
 * @experimental
 */
function createSession(options: SessionOptions = {}) {
  const session: Session = {
    state: emptyState(),
    options,
    api: options.api ?? null,
    token: "",
    tokenSource: "",
    clock: createDataClock(() => {
      void refreshCards(session)
    }, options.cardIntervalMs ?? CARD_INTERVAL_MS),
    watchAbort: null,
    noticeId: null,
    loginWork: null,
    generation: 0,
    redraw: options.onRedraw ?? (() => {}),
    async bootstrap() {
      const found = findToken(options)
      if (!found) {
        session.state.screen = "login"
        session.redraw()
        return
      }
      session.tokenSource = found.source
      try {
        await afterLogin(session, found.token)
      } catch (error) {
        session.state.screen = "login"
        session.state.loginError = error instanceof Error ? error.message : String(error)
        session.redraw()
      }
    },
    async submitLogin() {
      if (session.loginWork) {
        return session.loginWork
      }
      if (session.state.screen !== "login") {
        return
      }
      const token = session.state.tokenInput.trim()
      if (!token) {
        session.state.loginError = "Paste an access token to continue."
        session.redraw()
        return
      }
      session.loginWork = (async () => {
        session.state.loginBusy = true
        session.state.loginError = ""
        session.redraw()
        try {
          connectApi(session, token, findTeamId(options))
          const api = session.api
          if (!api) {
            throw new ApiError("No API client", 500)
          }
          await api.user()
          storeToken(token, options)
          session.state.tokenInput = ""
          session.state.loginBusy = false
          session.tokenSource = "app"
          await afterLogin(session, token)
        } catch (error) {
          session.state.loginBusy = false
          session.state.loginError = error instanceof Error ? error.message : String(error)
          session.redraw()
        }
      })().finally(() => {
        session.loginWork = null
      })
      return session.loginWork
    },
    loadProjects: () => loadProjects(session),
    openProject: (id: string) => {
      const project = session.state.projects.find((row) => row.id === id)
      if (!project) {
        return Promise.resolve()
      }
      session.state.highlightedProject = id
      return loadOverview(session, project)
    },
    backToProjects() {
      stopWatch(session)
      session.state.screen = "projects"
      session.state.overview = null
      session.state.menuOpen = false
      session.redraw()
    },
    refreshCards: () => refreshCards(session),
    copyProductionUrl(copy) {
      const url = session.state.overview?.production?.url
      if (!url) {
        noticeTimer(session, "No production URL")
        return
      }
      copy(url.startsWith("http") ? url : `https://${url}`)
      session.state.menuOpen = false
      noticeTimer(session, "Copied production URL")
    },
    runMenuAction(action, copy) {
      session.state.menuOpen = false
      if (action === "git") {
        const url = session.state.overview?.project.gitUrl
        if (!url) {
          noticeTimer(session, "No git repository linked")
          return
        }
        copy(url)
        noticeTimer(session, "Copied git repository URL")
        return
      }
      const notices: Record<string, string> = {
        favorite: "Favorites are not in this cut",
        logs: "Logs are not in this cut",
        domains: "Domain management is not in this cut",
        transfer: "Transfer is not in this cut",
        settings: "Settings are not in this cut",
        import: "Import Directory is not in this cut",
      }
      const message = notices[action]
      if (message) {
        noticeTimer(session, message)
      }
    },
    attach(redraw) {
      session.redraw = redraw
    },
    stop() {
      session.clock.stop()
      stopWatch(session)
      if (session.noticeId) {
        clearTimeout(session.noticeId)
        session.noticeId = null
      }
    },
  }
  return session
}

export { type Session, type SessionOptions, createSession, emptyState }
