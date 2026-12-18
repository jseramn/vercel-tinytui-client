import { isInFlight } from "./format.ts"
import type { DeploymentSummary, ProjectRow, StatusCheck, UserInfo } from "./types.ts"

const API = "https://api.vercel.com"
const DEFAULT_POLL_MS = 5_000
const MIN_POLL_MS = 1_000
const MAX_POLL_MS = 60_000

/** @experimental */
interface ApiErrorInfo {
  status: number
  message: string
}

/** @experimental */
class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = "ApiError"
    this.status = status
  }
}

/** @experimental */
interface WatchHandlers {
  onUpdate: (deployment: DeploymentSummary) => void
  onError: (error: string) => void
}

/** @experimental */
interface VercelApi {
  user: () => Promise<UserInfo>
  teamName: (teamId: string) => Promise<string>
  projects: () => Promise<ProjectRow[]>
  production: (projectId: string) => Promise<DeploymentSummary | null>
  deployment: (id: string) => Promise<{ deployment: DeploymentSummary; pollMs: number }>
  domains: (projectId: string) => Promise<string[]>
  analytics: (projectId: string) => Promise<{ visitors: number | null; pageviews: number | null }>
  observability: (projectId: string) => Promise<{ errors: number | null }>
  watchProduction: (id: string, handlers: WatchHandlers, signal: AbortSignal) => void
}

/** @experimental */
interface HttpApiOptions {
  token: string
  teamId?: string | null
  fetch?: typeof fetch
  now?: () => number
}

function asRecord(value: unknown) {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null
}

function asString(value: unknown) {
  return typeof value === "string" ? value : ""
}

function asNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0
}

function errorMessage(json: unknown, fallback: string) {
  const record = asRecord(json)
  const nested = asRecord(record?.error)
  const message = asString(nested?.message) || asString(record?.message) || asString(record?.error)
  return message || fallback
}

function addTeam(path: string, teamId: string | null | undefined) {
  if (!teamId) {
    return path
  }
  return path.includes("?")
    ? `${path}&teamId=${encodeURIComponent(teamId)}`
    : `${path}?teamId=${encodeURIComponent(teamId)}`
}

function parseReadyState(value: unknown) {
  return asString(value).toUpperCase()
}

function parseDeployment(raw: unknown) {
  const record = asRecord(raw)
  if (!record) {
    return null
  }
  const id = asString(record.uid) || asString(record.id)
  if (!id) {
    return null
  }
  const meta = asRecord(record.meta)
  const creator = asRecord(record.creator)
  const aliases = Array.isArray(record.alias) ? record.alias.map(asString).filter(Boolean) : []
  const url = asString(record.url) || asString(record.deploymentHostname) || aliases[0] || ""
  const deployment: DeploymentSummary = {
    id,
    url,
    readyState: parseReadyState(record.readyState),
    createdAt: asNumber(record.createdAt) || asNumber(record.buildingAt),
    target: asString(record.target) || null,
    commitSha: asString(meta?.githubCommitSha) || asString(meta?.gitlabCommitSha) || null,
    commitMessage:
      asString(meta?.githubCommitMessage) || asString(meta?.gitlabCommitMessage) || null,
    creator: asString(creator?.username) || asString(creator?.email) || null,
  }
  return deployment
}

function parseChecks(raw: unknown) {
  if (!Array.isArray(raw)) {
    return [] as StatusCheck[]
  }
  const checks: StatusCheck[] = []
  for (const item of raw) {
    const record = asRecord(item)
    if (!record) {
      continue
    }
    const id = asString(record.uid) || asString(record.id)
    if (!id) {
      continue
    }
    checks.push({ id, readyState: parseReadyState(record.readyState) })
    if (checks.length >= 5) {
      break
    }
  }
  return checks
}

function parseProject(raw: unknown) {
  const record = asRecord(raw)
  if (!record) {
    return null
  }
  const id = asString(record.id)
  const name = asString(record.name)
  if (!id || !name) {
    return null
  }
  const targets = asRecord(record.targets)
  const production = parseDeployment(targets?.production)
  const latest = parseChecks(record.latestDeployments)
  const row: ProjectRow = {
    id,
    name,
    accountId: asString(record.accountId),
    framework: asString(record.framework) || null,
    gitUrl: gitUrlFrom(asRecord(record.link)),
    checks: latest.length
      ? latest
      : production
        ? [{ id: production.id, readyState: production.readyState }]
        : [],
    production,
  }
  return row
}

function gitUrlFrom(link: Record<string, unknown> | null) {
  if (!link) {
    return null
  }
  const org = asString(link.org) || asString(link.owner)
  const repo = asString(link.repo)
  if (!org || !repo) {
    return null
  }
  const type = asString(link.type)
  if (type === "gitlab") {
    return `https://gitlab.com/${org}/${repo}`
  }
  if (type === "bitbucket") {
    return `https://bitbucket.org/${org}/${repo}`
  }
  return `https://github.com/${org}/${repo}`
}

function pickCount(record: Record<string, unknown> | null, keys: string[]) {
  if (!record) {
    return null
  }
  for (const key of keys) {
    const value = record[key]
    if (typeof value === "number" && Number.isFinite(value)) {
      return value
    }
  }
  return null
}

function nestedCount(json: unknown, keys: string[]) {
  const record = asRecord(json)
  const data = asRecord(record?.data) ?? record
  const direct = pickCount(data, keys)
  if (direct !== null) {
    return direct
  }
  if (Array.isArray(record?.data)) {
    const first = asRecord(record.data[0])
    return pickCount(first, keys)
  }
  if (Array.isArray(record?.results)) {
    const first = asRecord(record.results[0])
    return pickCount(first, keys)
  }
  return pickCount(record, keys)
}

/** How long to wait before the next status poll, from the response the server sent. */
function pollDelayMs(headers: Headers) {
  const retry = headers.get("retry-after")
  if (retry) {
    const seconds = Number(retry)
    if (!Number.isNaN(seconds) && seconds >= 0) {
      return Math.min(MAX_POLL_MS, Math.max(MIN_POLL_MS, seconds * 1000))
    }
    const date = Date.parse(retry)
    if (!Number.isNaN(date)) {
      return Math.min(MAX_POLL_MS, Math.max(MIN_POLL_MS, date - Date.now()))
    }
  }
  const cache = headers.get("cache-control")
  const maxAge = cache ? /max-age=(\d+)/i.exec(cache) : null
  if (maxAge) {
    return Math.min(MAX_POLL_MS, Math.max(MIN_POLL_MS, Number(maxAge[1]) * 1000))
  }
  return DEFAULT_POLL_MS
}

function updateFromEvent(json: unknown) {
  const record = asRecord(json)
  if (!record) {
    return null
  }
  const payload = asRecord(record.payload) ?? asRecord(record.info) ?? record
  const readyState = parseReadyState(payload?.readyState) || parseReadyState(record.readyState)
  const id = asString(payload?.id) || asString(payload?.uid) || asString(record.id)
  if (!readyState && !id) {
    return null
  }
  return parseDeployment({ ...payload, id: id || asString(payload?.uid), readyState })
}

/**
 * HTTP client for the Vercel REST API. One process, one token; no CLI child.
 * @experimental
 */
function createHttpApi(options: HttpApiOptions) {
  const fetchImpl = options.fetch ?? fetch
  const now = options.now ?? Date.now
  const teamId = options.teamId ?? null

  function headersFor(init: RequestInit = {}) {
    const headers = new Headers(init.headers)
    headers.set("Authorization", `Bearer ${options.token}`)
    if (!headers.has("Accept")) {
      headers.set("Accept", "application/json")
    }
    return headers
  }

  function urlFor(path: string) {
    return `${API}${addTeam(path, teamId)}`
  }

  async function request(path: string, init: RequestInit = {}) {
    const response = await fetchImpl(urlFor(path), { ...init, headers: headersFor(init) })
    const text = await response.text()
    let json: unknown = null
    if (text) {
      try {
        json = JSON.parse(text)
      } catch {
        json = { message: text.slice(0, 200) }
      }
    }
    return { response, json, text }
  }

  async function openStream(path: string, init: RequestInit = {}) {
    return fetchImpl(urlFor(path), { ...init, headers: headersFor(init) })
  }

  async function jsonGet(path: string) {
    const { response, json } = await request(path)
    if (!response.ok) {
      throw new ApiError(errorMessage(json, `HTTP ${response.status}`), response.status)
    }
    return { json, headers: response.headers, status: response.status }
  }

  const api: VercelApi = {
    async user() {
      const { json } = await jsonGet("/v2/user")
      const record = asRecord(json)
      const user = asRecord(record?.user) ?? record
      if (!user) {
        throw new ApiError("No user in response", 500)
      }
      const info: UserInfo = {
        id: asString(user.uid) || asString(user.id),
        username: asString(user.username),
        name: asString(user.name) || asString(user.username),
        defaultTeamId: asString(user.defaultTeamId) || null,
      }
      if (!info.id) {
        throw new ApiError("No user in response", 500)
      }
      return info
    },

    async teamName(id) {
      try {
        const { json } = await jsonGet(`/v2/teams/${encodeURIComponent(id)}`)
        const record = asRecord(json)
        return asString(record?.name) || asString(record?.slug) || id
      } catch {
        return id
      }
    },

    async projects() {
      const rows: ProjectRow[] = []
      const load = async (from: string, page: number) => {
        if (page >= 20) {
          return rows
        }
        const query = from
          ? `/v10/projects?limit=100&from=${encodeURIComponent(from)}`
          : "/v10/projects?limit=100"
        const { json } = await jsonGet(query)
        const record = asRecord(json)
        const list = Array.isArray(record?.projects)
          ? record.projects
          : Array.isArray(json)
            ? json
            : []
        for (const item of list) {
          const row = parseProject(item)
          if (row) {
            rows.push(row)
          }
        }
        const pagination = asRecord(record?.pagination)
        const next = pagination?.next
        if (next === null || next === undefined || next === "") {
          return rows
        }
        return load(String(next), page + 1)
      }
      return load("", 0)
    },

    async production(projectId) {
      const { json } = await jsonGet(
        `/v6/deployments?projectId=${encodeURIComponent(projectId)}&target=production&limit=1`,
      )
      const record = asRecord(json)
      const list = Array.isArray(record?.deployments) ? record.deployments : []
      return parseDeployment(list[0])
    },

    async deployment(id) {
      const { json, headers } = await jsonGet(`/v13/deployments/${encodeURIComponent(id)}`)
      const deployment = parseDeployment(json)
      if (!deployment) {
        throw new ApiError("No deployment in response", 500)
      }
      return { deployment, pollMs: pollDelayMs(headers) }
    },

    async domains(projectId) {
      const { json } = await jsonGet(`/v9/projects/${encodeURIComponent(projectId)}/domains`)
      const record = asRecord(json)
      const list = Array.isArray(record?.domains) ? record.domains : []
      const names: string[] = []
      for (const item of list) {
        const name = asString(asRecord(item)?.name)
        if (name) {
          names.push(name)
        }
      }
      return names
    },

    async analytics(projectId) {
      const { json } = await jsonGet(
        `/v1/query/web-analytics/visits/count?projectId=${encodeURIComponent(projectId)}`,
      )
      return {
        visitors: nestedCount(json, ["visitors", "visitorsCount"]),
        pageviews: nestedCount(json, ["pageviews", "pageViews", "count"]),
      }
    },

    async observability(projectId) {
      const until = now()
      const since = until - 24 * 60 * 60 * 1000
      const { response, json } = await request("/v2/observability/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          metric: "error",
          scope: { type: "project", projectId },
          aggregation: "count",
          startTime: new Date(since).toISOString(),
          endTime: new Date(until).toISOString(),
        }),
      })
      if (!response.ok) {
        throw new ApiError(errorMessage(json, `HTTP ${response.status}`), response.status)
      }
      return { errors: nestedCount(json, ["count", "value", "errors", "errorCount"]) }
    },

    watchProduction(id, handlers, signal) {
      const live = () => !signal.aborted

      const consumeLine = (line: string) => {
        if (!line.startsWith("{")) {
          return false
        }
        try {
          const update = updateFromEvent(JSON.parse(line))
          if (update) {
            handlers.onUpdate(update)
            if (!isInFlight(update.readyState)) {
              return true
            }
          }
        } catch {
          // A non-event line is ignored.
        }
        return false
      }

      const stream = async () => {
        const response = await openStream(
          `/v3/deployments/${encodeURIComponent(id)}/events?follow=1&builds=1&direction=forward`,
          { signal, headers: { Accept: "application/x-ndjson, application/json" } },
        )
        if (!response.ok || !response.body) {
          throw new ApiError("No deployment event stream", response.status)
        }
        const decoder = new TextDecoder()
        let buffer = ""
        for await (const chunk of response.body) {
          if (!live()) {
            return
          }
          buffer += decoder.decode(chunk, { stream: true })
          let newline = buffer.indexOf("\n")
          while (newline >= 0) {
            const line = buffer.slice(0, newline).trim()
            buffer = buffer.slice(newline + 1)
            if (consumeLine(line)) {
              return
            }
            newline = buffer.indexOf("\n")
          }
        }
      }

      const poll = async () => {
        if (!live()) {
          return
        }
        try {
          const { deployment, pollMs } = await api.deployment(id)
          handlers.onUpdate(deployment)
          if (!isInFlight(deployment.readyState)) {
            return
          }
          await wait(pollMs, signal)
        } catch (error) {
          if (!live()) {
            return
          }
          handlers.onError(error instanceof Error ? error.message : String(error))
          await wait(DEFAULT_POLL_MS, signal)
        }
        return poll()
      }

      stream().catch(() => {
        if (live()) {
          void poll()
        }
      })
    },
  }

  return api
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (signal.aborted) {
      resolve()
      return
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      resolve()
    }
    signal.addEventListener("abort", onAbort, { once: true })
  })
}

export {
  ApiError,
  type ApiErrorInfo,
  type HttpApiOptions,
  type VercelApi,
  type WatchHandlers,
  createHttpApi,
  parseDeployment,
  parseProject,
  pollDelayMs,
}
