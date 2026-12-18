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
import { drawSidebar, drawSidebarEdge, SIDEBAR_COLUMNS } from "../chrome.ts"
import { isInFlight, logoColor, matchesQuery, projectLetter, spinnerFrame } from "../format.ts"
import type { Session } from "../session.ts"
import { AMBER, GREEN, MUTED, PAGE, RAISED, RED, TEXT } from "../theme.ts"
import type { StatusCheck } from "../types.ts"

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

function drawLogo(frame: Frame, x: number, y: number, name: string) {
  text(frame, x, y, ` ${projectLetter(name)} `, { fg: TEXT, bg: logoColor(name), bold: true })
}

/**
 * Project list: capture layout — sidebar, All Projects, Overview, search, name + logo + checks.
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
  const [title, tab, search, body, status] = split(page, "rows", [2, 2, 2, -1, 1])
  text(frame, title.x, title.y, truncate("All Projects", title.columns), {
    fg: TEXT,
    bg: PAGE,
    bold: true,
  })
  text(frame, tab.x, tab.y, truncate("Overview", tab.columns), { fg: TEXT, bg: PAGE, bold: true })
  if (tab.rows > 1) {
    const under = Math.min(8, tab.columns)
    text(frame, tab.x, tab.y + 1, "─".repeat(under), { fg: TEXT, bg: PAGE })
  }
  Input.Root(
    frame,
    {
      id: "search",
      label: "Search",
      value: session.state.query,
      placeholder: "Search",
      onValueChange: (value) => {
        session.state.query = value
      },
    },
    (root) =>
      Input.Field(root, search, (field) => {
        paint(field.frame, field.rect, { bg: RAISED })
        const shown = session.state.query
        const label = shown || "Search"
        text(
          field.frame,
          field.rect.x + 1,
          field.rect.y,
          truncate(label, Math.max(0, field.rect.columns - 2)),
          shown ? { fg: TEXT, bg: RAISED } : { fg: MUTED, bg: RAISED },
          field.rect,
        )
        if (field.focused) {
          const cursor = Math.min(Math.max(0, field.rect.columns - 2), widthOf(shown) + 1)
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
        const at = visible.findIndex((project) => project.id === content.api.current())
        let offset = content.state.offset
        if (at >= 0) {
          if (at < offset) {
            offset = at
          }
          if (at >= offset + rows) {
            offset = at - rows + 1
          }
        }
        offset = Math.max(0, Math.min(offset, Math.max(0, visible.length - rows)))
        content.state.offset = offset
        for (let row = 0; row < rows && offset + row < visible.length; row++) {
          const project = visible[offset + row]
          if (!project) {
            continue
          }
          const rect = { x, y: y + row, columns, rows: 1 }
          Listbox.Item(
            content,
            rect,
            (item) => {
              const marks = project.checks
              const markText = marks.map((check) => checkMark(check, frame.time)).join(" ")
              const markWidth = widthOf(markText)
              const on = project.id === content.api.current()
              const bg = on ? RAISED : PAGE
              paint(item.frame, rect, { bg })
              drawLogo(item.frame, x, rect.y, project.name)
              const nameX = x + 4
              const nameWidth = Math.max(0, columns - markWidth - 6)
              text(
                item.frame,
                nameX,
                rect.y,
                truncate(project.name, nameWidth),
                { fg: TEXT, bg, bold: on },
                rect,
              )
              let cursor = x + columns - markWidth
              for (const check of marks) {
                if (isInFlight(check.readyState)) {
                  inFlight = true
                }
                const mark = checkMark(check, frame.time)
                text(
                  item.frame,
                  cursor,
                  rect.y,
                  mark,
                  { fg: checkColor(check.readyState), bg },
                  rect,
                )
                cursor += widthOf(mark) + 1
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

export { checkColor, checkMark, drawProjects }
