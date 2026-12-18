import { type Frame, paint, type Rect, text, truncate, widthOf } from "tui"
import { drawMark } from "./triangle.ts"
import type { Session } from "./session.ts"
import { HAIRLINE, MUTED, PAGE, RAISED, SIDEBAR, TEXT } from "./theme.ts"

/** @experimental */
interface NavItem {
  id: string
  label: string
  icon: string
  chevron?: boolean
}

const TEAM_NAV: NavItem[] = [
  { id: "projects", label: "Projects", icon: "▦" },
  { id: "deployments", label: "Deployments", icon: "▢" },
  { id: "ci", label: "CI", icon: "ϟ" },
  { id: "logs", label: "Logs", icon: "≡", chevron: true },
  { id: "traces", label: "Traces", icon: "⑂", chevron: true },
  { id: "analytics", label: "Analytics", icon: "▱" },
  { id: "speed-insights", label: "Speed Insights", icon: "◷" },
  { id: "observability", label: "Observability", icon: "◎", chevron: true },
  { id: "firewall", label: "Firewall", icon: "▣", chevron: true },
  { id: "cdn", label: "CDN", icon: "○" },
  { id: "environment-variables", label: "Environment Variables", icon: "≣" },
  { id: "domains", label: "Domains", icon: "▢" },
  { id: "connect", label: "Connect", icon: "☍" },
  { id: "integrations", label: "Integrations", icon: "⊞" },
  { id: "storage", label: "Storage", icon: "▣" },
]

const PROJECT_NAV: NavItem[] = [
  { id: "overview", label: "Overview", icon: "▦" },
  ...TEAM_NAV.slice(1),
]

const SIDEBAR_COLUMNS = 28
const PILL = " Hobby "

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

function drawHobbyPill(frame: Frame, x: number, y: number) {
  const width = widthOf(PILL)
  paint(frame, { x, y, columns: width, rows: 1 }, { bg: RAISED })
  text(frame, x, y, PILL, { fg: MUTED, bg: RAISED })
}

function drawFindField(frame: Frame, rect: Rect) {
  paint(frame, rect, { bg: RAISED })
  const label = rect.columns >= 8 ? "⌕ Find" : "Find"
  text(frame, rect.x + 1, rect.y, truncate(label, Math.max(0, rect.columns - 5)), {
    fg: MUTED,
    bg: RAISED,
  })
  if (rect.columns >= 4) {
    const keyX = rect.x + rect.columns - 3
    paint(frame, { x: keyX, y: rect.y, columns: 3, rows: 1 }, { bg: HAIRLINE })
    text(frame, keyX + 1, rect.y, "F", { fg: MUTED, bg: HAIRLINE })
  }
}

/**
 * Top bar: left label, Overview centered, optional right slot for ···.
 * @experimental
 */
function drawTopBar(frame: Frame, rect: Rect, left: string) {
  paint(frame, rect, { bg: PAGE })
  const overview = "Overview"
  const mid = rect.x + Math.max(0, Math.floor((rect.columns - widthOf(overview)) / 2))
  if (left) {
    text(frame, rect.x, rect.y, truncate(left, Math.max(0, mid - rect.x - 1)), {
      fg: TEXT,
      bg: PAGE,
    })
  }
  text(frame, mid, rect.y, overview, { fg: TEXT, bg: PAGE, bold: true })
  if (rect.rows > 1) {
    text(frame, mid, rect.y + 1, "─".repeat(widthOf(overview)), { fg: TEXT, bg: PAGE })
  }
}

/**
 * Team dashboard sidebar from the capture: one-line header, Find, pill nav, footer identity.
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
  drawMark(frame, rect.x + 1, rect.y, SIDEBAR)
  const pillWidth = widthOf(PILL)
  const nameX = rect.x + 3
  const nameMax = Math.max(0, rect.columns - 3 - pillWidth - 4)
  const name = truncate(teamLabel(session), nameMax)
  text(frame, nameX, rect.y, name, { fg: TEXT, bg: SIDEBAR, bold: true })
  const pillX = nameX + widthOf(name) + 1
  drawHobbyPill(frame, pillX, rect.y)
  const chevronX = pillX + pillWidth + 1
  if (chevronX < rect.x + rect.columns - 1) {
    text(frame, chevronX, rect.y, "▾", { fg: MUTED, bg: SIDEBAR })
  }
  if (rect.rows > 2) {
    drawFindField(frame, { x: rect.x + 1, y: rect.y + 2, columns: inner, rows: 1 })
  }
  const items = selected === "overview" ? PROJECT_NAV : TEAM_NAV
  const footerRows = identityLabel(session) ? 2 : 1
  const navTop = 3
  let y = rect.y + navTop
  const bottom = rect.y + rect.rows - footerRows
  for (let index = 0; index < items.length && y < bottom; index++) {
    const item = items[index]
    if (!item) {
      continue
    }
    if (item.id === "environment-variables" && y + 1 < bottom) {
      drawRule(frame, rect.x + 1, y, inner)
      y += 1
      if (y >= bottom) {
        break
      }
    }
    const on = item.id === selected
    const bg = on ? RAISED : SIDEBAR
    if (on) {
      paint(frame, { x: rect.x + 1, y, columns: Math.max(0, rect.columns - 2), rows: 1 }, { bg })
    }
    const icon = glyph(item.icon)
    text(frame, rect.x + 1, y, icon, { fg: on ? TEXT : MUTED, bg, bold: on })
    const chevron = item.chevron ? " ›" : ""
    const labelWidth = Math.max(0, rect.columns - 5 - widthOf(chevron))
    text(frame, rect.x + 3, y, truncate(item.label, labelWidth) + chevron, {
      fg: on ? TEXT : MUTED,
      bg,
      bold: on,
    })
    y += 1
  }
  const who = identityLabel(session)
  if (who && rect.rows >= 2) {
    const fy = rect.y + rect.rows - 1
    const letter = who.trim().charAt(0).toUpperCase() || "?"
    paint(frame, { x: rect.x + 1, y: fy, columns: 3, rows: 1 }, { bg: RAISED })
    text(frame, rect.x + 2, fy, letter, { fg: TEXT, bg: RAISED })
    text(frame, rect.x + 5, fy, truncate(who, Math.max(0, inner - 6)), { fg: MUTED, bg: SIDEBAR })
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

export {
  PROJECT_NAV,
  SIDEBAR_COLUMNS,
  TEAM_NAV,
  drawSidebar,
  drawSidebarEdge,
  drawTopBar,
  teamLabel,
}
