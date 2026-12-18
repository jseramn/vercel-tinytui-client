import { type Frame, paint, type Rect, text, truncate, widthOf } from "tui"
import { drawTriangle } from "./triangle.ts"
import type { Session } from "./session.ts"
import { HAIRLINE, MUTED, RAISED, SIDEBAR, TEXT } from "./theme.ts"

/** @experimental */
interface NavItem {
  id: string
  label: string
  icon: string
}

const TEAM_NAV: NavItem[] = [
  { id: "projects", label: "Projects", icon: "▣" },
  { id: "deployments", label: "Deployments", icon: "△" },
  { id: "ci", label: "CI", icon: "◎" },
  { id: "logs", label: "Logs", icon: "≡" },
  { id: "traces", label: "Traces", icon: "↝" },
  { id: "analytics", label: "Analytics", icon: "▦" },
  { id: "speed-insights", label: "Speed Insights", icon: "◷" },
  { id: "observability", label: "Observability", icon: "◉" },
  { id: "firewall", label: "Firewall", icon: "⬡" },
  { id: "cdn", label: "CDN", icon: "◈" },
  { id: "environment-variables", label: "Environment Variables", icon: "≣" },
  { id: "domains", label: "Domains", icon: "○" },
  { id: "connect", label: "Connect", icon: "☍" },
  { id: "integrations", label: "Integrations", icon: "⊞" },
  { id: "storage", label: "Storage", icon: "▢" },
]

const PROJECT_NAV: NavItem[] = [
  { id: "overview", label: "Overview", icon: "▣" },
  ...TEAM_NAV.slice(1),
]

const SIDEBAR_COLUMNS = 28

function glyph(raw: string) {
  return widthOf(raw) === 1 ? raw : "·"
}

function teamLabel(session: Session) {
  return session.state.teamName || session.state.user?.username || "Vercel"
}

function identityLabel(session: Session) {
  return session.state.user?.username || session.state.user?.name || ""
}

function drawRule(frame: Frame, x: number, y: number, columns: number) {
  if (columns <= 0) {
    return
  }
  text(
    frame,
    x,
    y,
    "─".repeat(columns),
    { fg: HAIRLINE, bg: SIDEBAR },
    {
      x,
      y,
      columns,
      rows: 1,
    },
  )
}

/**
 * Team dashboard sidebar from the capture: identity, Hobby, Find, nav, footer.
 * Only Projects (team) / Overview (project) is the current page; the rest is inert.
 * @experimental
 */
function drawSidebar(
  frame: Frame,
  rect: Rect,
  session: Session,
  selected: "projects" | "overview",
) {
  paint(frame, rect, { bg: SIDEBAR })
  const inner = Math.max(0, rect.columns - 2)
  const markX = rect.x + 1
  const textX = rect.x + 8
  const nameWidth = Math.max(0, rect.columns - 9)
  drawTriangle(frame, { x: markX, y: rect.y, columns: 6, rows: 3 })
  text(frame, textX, rect.y, truncate(teamLabel(session), nameWidth), {
    fg: TEXT,
    bg: SIDEBAR,
    bold: true,
  })
  text(frame, textX, rect.y + 1, truncate("Hobby", nameWidth), { fg: MUTED, bg: SIDEBAR })
  if (rect.rows > 5) {
    paint(frame, { x: rect.x + 1, y: rect.y + 4, columns: inner, rows: 1 }, { bg: RAISED })
    text(frame, rect.x + 2, rect.y + 4, truncate("Find", Math.max(0, inner - 2)), {
      fg: MUTED,
      bg: RAISED,
    })
  }
  const items = selected === "overview" ? PROJECT_NAV : TEAM_NAV
  const footerRows = identityLabel(session) ? 3 : 1
  const navTop = 6
  const navRoom = Math.max(0, rect.rows - navTop - footerRows)
  for (let index = 0; index < items.length && index < navRoom; index++) {
    const item = items[index]
    if (!item) {
      continue
    }
    const y = rect.y + navTop + index
    const on = item.id === selected
    const bg = on ? RAISED : SIDEBAR
    if (on) {
      paint(frame, { x: rect.x, y, columns: rect.columns, rows: 1 }, { bg })
    }
    const icon = glyph(item.icon)
    text(frame, markX, y, icon, { fg: on ? TEXT : MUTED, bg, bold: on })
    text(frame, rect.x + 3, y, truncate(item.label, Math.max(0, rect.columns - 5)), {
      fg: on ? TEXT : MUTED,
      bg,
      bold: on,
    })
  }
  const who = identityLabel(session)
  if (who && rect.rows >= 2) {
    const y = rect.y + rect.rows - 2
    drawRule(frame, rect.x + 1, y, inner)
    text(frame, rect.x + 1, y + 1, truncate(who, inner), { fg: MUTED, bg: SIDEBAR })
  }
}

/**
 * A 1-column edge between the sidebar and the page.
 * @experimental
 */
function drawSidebarEdge(frame: Frame, rect: Rect) {
  if (rect.columns < 1 || rect.rows < 1) {
    return
  }
  for (let row = 0; row < rect.rows; row++) {
    text(frame, rect.x, rect.y + row, "│", { fg: HAIRLINE, bg: SIDEBAR })
  }
}

export { PROJECT_NAV, SIDEBAR_COLUMNS, TEAM_NAV, drawSidebar, drawSidebarEdge, teamLabel }
