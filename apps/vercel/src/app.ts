import { type AppOptions, type Frame, type Key, matchesShortcut } from "tui"
import type { Session, SessionOptions } from "./session.ts"
import { createSession } from "./session.ts"
import { drawLogin } from "./screens/login.ts"
import { drawOverview } from "./screens/overview.ts"
import { drawProjects } from "./screens/projects.ts"
import { vercelTheme } from "./theme.ts"

/** @experimental */
interface Dashboard {
  session: Session
  appOptions: AppOptions
  attach: (redraw: () => void) => void
  bootstrap: () => Promise<void>
  stop: () => void
}

function view(frame: Frame, session: Session) {
  if (session.state.screen === "login") {
    drawLogin(frame, session)
    return
  }
  if (session.state.screen === "overview") {
    drawOverview(frame, session)
    return
  }
  drawProjects(frame, session)
}

function keys(key: Key, session: Session) {
  if (matchesShortcut(key, "ctrl+c")) {
    return false
  }
  if (key.name === "escape") {
    if (session.state.menuOpen) {
      session.state.menuOpen = false
      return true
    }
    if (session.state.screen === "overview") {
      session.backToProjects()
      return true
    }
  }
  return false
}

/**
 * The v0.1.1 Vercel dashboard TUI: web UI redrawn in cells, login, list, overview.
 * @experimental
 */
function createDashboard(options: SessionOptions = {}) {
  const session = createSession(options)
  const dashboard: Dashboard = {
    session,
    appOptions: {
      view: (frame) => view(frame, session),
      keys: (key) => keys(key, session),
      mouse: true,
      theme: vercelTheme,
    },
    attach(redraw) {
      session.attach(redraw)
    },
    bootstrap() {
      return session.bootstrap()
    },
    stop() {
      session.stop()
    },
  }
  return dashboard
}

export { type Dashboard, createDashboard }
