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
import { isInFlight, matchesQuery, spinnerFrame } from "../format.ts"
import type { Session } from "../session.ts"
import { AMBER, GREEN, MUTED, PAGE, RED, SURFACE, TEXT } from "../theme.ts"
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
  if (check.readyState === "READY") {
    return "●"
  }
  if (check.readyState === "ERROR") {
    return "●"
  }
  return "○"
}

/**
 * Project list: sidebar with Projects, search, name and status checks.
 * @experimental
 */
function drawProjects(frame: Frame, session: Session) {
  paint(frame, frame.rect, { bg: PAGE })
  const [side, main] = split(frame.rect, "columns", [16, -1], 0)
  paint(frame, side, { bg: SURFACE })
  text(frame, side.x + 1, side.y, truncate("Vercel", side.columns - 2), {
    fg: TEXT,
    bg: SURFACE,
    bold: true,
  })
  text(frame, side.x + 1, side.y + 2, truncate("Projects", side.columns - 2), {
    fg: TEXT,
    bg: SURFACE,
    bold: true,
  })
  const [search, body, status] = split(main, "rows", [1, -1, 1])
  Input.Root(
    frame,
    {
      id: "search",
      label: "Search",
      value: session.state.query,
      placeholder: "Search projects…",
      onValueChange: (value) => {
        session.state.query = value
      },
    },
    (root) => Input.Field(root, search),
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
              const nameWidth = Math.max(0, columns - markWidth - 3)
              text(item.frame, x + 1, rect.y, truncate(project.name, nameWidth), item.style, rect)
              let cursor = x + columns - markWidth - 1
              for (const check of marks) {
                if (isInFlight(check.readyState)) {
                  inFlight = true
                }
                const mark = checkMark(check, frame.time)
                text(item.frame, cursor, rect.y, mark, { fg: checkColor(check.readyState) }, rect)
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
  } else {
    footer = `${visible.length} project${visible.length === 1 ? "" : "s"}   Enter open   Ctrl+C quit`
  }
  if (session.state.notice) {
    footer = session.state.notice
  }
  text(
    frame,
    status.x + 1,
    status.y,
    truncate(footer, status.columns - 2),
    session.state.projectsError ? frame.theme.destructive : { fg: MUTED, bg: PAGE },
  )
}

export { checkColor, checkMark, drawProjects }
