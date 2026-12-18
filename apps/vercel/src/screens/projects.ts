import {
  type Frame,
  Input,
  Listbox,
  type ListboxItem,
  paint,
  split,
  text,
  truncate,
  widthOf,
} from "tui"
import { drawSidebar, drawSidebarEdge, drawTopBar, SIDEBAR_COLUMNS } from "../chrome.ts"
import {
  hostOf,
  isInFlight,
  logoColor,
  matchesQuery,
  projectLetter,
  spinnerFrame,
} from "../format.ts"
import type { Session } from "../session.ts"
import { AMBER, BLUE, GREEN, MUTED, PAGE, RAISED, RED, TEXT } from "../theme.ts"
import type { ProjectRow, StatusCheck } from "../types.ts"

const ROW_H = 2
const LOGO_W = 3
const RING_W = 3

function checkColor(readyState: string) {
  if (readyState === "READY") {
    return GREEN
  }
  if (readyState === "ERROR") {
    return RED
  }
  if (isInFlight(readyState)) {
    return AMBER
  }
  return MUTED
}

function checkMark(check: StatusCheck, time: number) {
  if (isInFlight(check.readyState)) {
    return spinnerFrame(time)
  }
  if (check.readyState === "READY" || check.readyState === "ERROR") {
    return "●"
  }
  return "○"
}

function projectDomain(project: ProjectRow) {
  const url = project.production?.url
  if (!url) {
    return "No Production Deployment"
  }
  return hostOf(url)
}

function drawLogo(frame: Frame, x: number, y: number, name: string, rows: number) {
  const bg = logoColor(name)
  paint(frame, { x, y, columns: LOGO_W, rows }, { bg })
  text(frame, x + 1, y, projectLetter(name), { fg: TEXT, bg, bold: true })
}

function drawStatusRing(frame: Frame, x: number, y: number, project: ProjectRow, bg: `#${string}`) {
  const check = project.checks[0]
  if (!check) {
    text(frame, x + 1, y, "○", { fg: MUTED, bg })
    return false
  }
  if (isInFlight(check.readyState)) {
    text(frame, x + 1, y, spinnerFrame(frame.time), { fg: AMBER, bg })
    return true
  }
  if (check.readyState === "ERROR") {
    text(frame, x + 1, y, "✕", { fg: RED, bg })
    return false
  }
  if (check.readyState === "READY") {
    text(frame, x, y, "✓", { fg: BLUE, bg, bold: true })
    text(frame, x + 2, y, "›", { fg: MUTED, bg })
    return false
  }
  text(frame, x + 1, y, "○", { fg: MUTED, bg })
  return false
}

/**
 * Project list: capture layout — one-row sidebar header, centered Overview, two-line rows.
 * @experimental
 */
function drawProjects(frame: Frame, session: Session) {
  paint(frame, frame.rect, { bg: PAGE })
  const [side, edge, main] = split(frame.rect, "columns", [SIDEBAR_COLUMNS, 1, -1], 0)
  drawSidebar(frame, side, session, "projects")
  drawSidebarEdge(frame, edge)
  const pad = main.columns > 40 ? 2 : 1
  const page = {
    x: main.x + pad,
    y: main.y,
    columns: Math.max(0, main.columns - pad * 2),
    rows: main.rows,
  }
  const [top, search, body, status] = split(page, "rows", [2, 1, -1, 1])
  drawTopBar(frame, top, "All Projects")
  Input.Root(
    frame,
    {
      id: "search",
      label: "Search Projects",
      value: session.state.query,
      placeholder: "Search Projects",
      onValueChange: (value) => {
        session.state.query = value
      },
    },
    (root) =>
      Input.Field(root, search, (field) => {
        paint(field.frame, field.rect, { bg: RAISED })
        const shown = session.state.query
        const label = shown ? shown : "⌕ Search Projects"
        text(
          field.frame,
          field.rect.x + 1,
          field.rect.y,
          truncate(label, Math.max(0, field.rect.columns - 4)),
          shown ? { fg: TEXT, bg: RAISED } : { fg: MUTED, bg: RAISED },
          field.rect,
        )
        if (field.rect.columns >= 3) {
          text(field.frame, field.rect.x + field.rect.columns - 2, field.rect.y, "/", {
            fg: MUTED,
            bg: RAISED,
          })
        }
        if (field.focused) {
          const cursor = Math.min(Math.max(0, field.rect.columns - 3), widthOf(shown) + 1)
          field.frame.cursor = { x: field.rect.x + cursor, y: field.rect.y }
        }
      }),
  )
  const visible = session.state.projects.filter((project) =>
    matchesQuery(project.name, session.state.query),
  )
  const items: ListboxItem[] = visible.map((project) => ({
    value: project.id,
    label: project.name,
  }))
  let inFlight = false
  Listbox.Root(
    frame,
    {
      id: "projects",
      label: "Projects",
      items,
      highlighted: session.state.highlightedProject,
      onHighlight: (value) => {
        session.state.highlightedProject = value
      },
      onValueChange: (value) => {
        void session.openProject(value)
      },
    },
    (root) =>
      Listbox.Content(root, body, (content) => {
        const { x, y, columns, rows } = content.rect
        const pageSize = Math.max(1, Math.floor(rows / ROW_H))
        const at = visible.findIndex((project) => project.id === content.api.current())
        let offset = content.state.offset
        if (at >= 0) {
          if (at < offset) {
            offset = at
          }
          if (at >= offset + pageSize) {
            offset = at - pageSize + 1
          }
        }
        offset = Math.max(0, Math.min(offset, Math.max(0, visible.length - pageSize)))
        content.state.offset = offset
        for (let row = 0; row < pageSize && offset + row < visible.length; row++) {
          const project = visible[offset + row]
          if (!project) {
            continue
          }
          const rect = { x, y: y + row * ROW_H, columns, rows: ROW_H }
          Listbox.Item(
            content,
            rect,
            (item) => {
              const on = project.id === content.api.current()
              const bg = on ? RAISED : PAGE
              paint(item.frame, rect, { bg })
              drawLogo(item.frame, x, rect.y, project.name, Math.min(2, rect.rows))
              const nameX = x + LOGO_W + 1
              const nameWidth = Math.max(0, columns - LOGO_W - RING_W - 3)
              text(item.frame, nameX, rect.y, truncate(project.name, nameWidth), {
                fg: TEXT,
                bg,
                bold: true,
              })
              if (rect.rows > 1) {
                text(item.frame, nameX, rect.y + 1, truncate(projectDomain(project), nameWidth), {
                  fg: MUTED,
                  bg,
                })
              }
              if (drawStatusRing(item.frame, x + columns - RING_W, rect.y, project, bg)) {
                inFlight = true
              }
            },
            { value: project.id, label: project.name },
          )
        }
      }),
  )
  if (inFlight) {
    frame.animate()
  }
  let footer = ""
  if (session.state.projectsLoading) {
    footer = "Loading projects…"
  } else if (session.state.projectsError) {
    footer = session.state.projectsError
  } else if (!visible.length) {
    footer = session.state.projects.length
      ? "No projects match that search."
      : "No projects on this account."
  }
  if (session.state.notice) {
    footer = session.state.notice
  }
  if (footer) {
    text(
      frame,
      status.x,
      status.y,
      truncate(footer, status.columns),
      session.state.projectsError ? frame.theme.destructive : { fg: MUTED, bg: PAGE },
    )
  }
}

export { checkColor, checkMark, drawProjects, projectDomain }
