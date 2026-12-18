import {
  Button,
  Dialog,
  drawBox,
  type Frame,
  Listbox,
  paint,
  split,
  text,
  truncate,
  widthOf,
} from "tui"
import { formatCount, isInFlight, shortSha, spinnerFrame, statusLabel, timeAgo } from "../format.ts"
import type { Session } from "../session.ts"
import { checkColor, checkMark } from "./projects.ts"
import { AMBER, MUTED, PAGE, SURFACE, TEXT } from "../theme.ts"

function productionUrl(session: Session) {
  const url = session.state.overview?.production?.url ?? ""
  if (!url) {
    return ""
  }
  return url.startsWith("http") ? url : `https://${url}`
}

function drawCard(frame: Frame, rect: ReturnType<typeof split>[0], title: string, lines: string[]) {
  if (rect.columns < 8 || rect.rows < 3) {
    return
  }
  paint(frame, rect, { bg: SURFACE })
  const inner = drawBox(frame.cells, rect, {
    title: ` ${title} `,
    style: frame.styles.style({ fg: "#333333", bg: SURFACE }),
    titleStyle: frame.styles.style({ fg: MUTED, bg: SURFACE }),
  })
  const x = inner.x + 1
  const width = Math.max(0, inner.columns - 2)
  lines.forEach((line, index) => {
    if (index < inner.rows) {
      text(frame, x, inner.y + index, truncate(line, width), { fg: TEXT, bg: SURFACE })
    }
  })
}

/**
 * Project overview: header, production, menu, Analytics, Observability, Domains.
 * @experimental
 */
function drawOverview(frame: Frame, session: Session) {
  paint(frame, frame.rect, { bg: PAGE })
  const overview = session.state.overview
  if (!overview) {
    return
  }
  const now = Date.now()
  const [header, rest] = split(frame.rect, "rows", [2, -1])
  const [titleRow, actionRow] = split(header, "rows", [1, 1])
  const name = overview.project.name
  const menuLabel = " ··· "
  const menuWidth = widthOf(menuLabel)
  text(frame, titleRow.x + 1, titleRow.y, truncate(name, titleRow.columns - menuWidth - 2), {
    fg: TEXT,
    bold: true,
  })
  Button.Root(
    frame,
    {
      id: "menu",
      label: "···",
      onPress: () => {
        session.state.menuOpen = !session.state.menuOpen
        frame.redraw()
      },
    },
    (root) =>
      Button.Content(root, {
        x: titleRow.x + titleRow.columns - menuWidth - 1,
        y: titleRow.y,
        columns: menuWidth,
        rows: 1,
      }),
  )
  const subtitle = overview.project.framework
    ? `${overview.project.framework} · Esc back`
    : "Esc back to projects"
  text(frame, actionRow.x + 1, actionRow.y, truncate(subtitle, actionRow.columns - 2), {
    fg: MUTED,
  })

  const [production, cards] = split(rest, "rows", [7, -1], 1)
  paint(frame, production, { bg: SURFACE })
  const inner = drawBox(frame.cells, production, {
    title: " Production ",
    style: frame.styles.style({ fg: "#333333", bg: SURFACE }),
    titleStyle: frame.styles.style({ fg: TEXT, bg: SURFACE, bold: true }),
  })
  const deploy = overview.production
  const px = inner.x + 2
  const pw = Math.max(0, inner.columns - 4)
  if (overview.productionError && !deploy) {
    text(frame, px, inner.y, truncate(overview.productionError, pw), {
      ...frame.theme.destructive,
      bg: SURFACE,
    })
  } else if (!deploy) {
    text(frame, px, inner.y, truncate("No production deployment.", pw), { fg: MUTED, bg: SURFACE })
  } else {
    const url = productionUrl(session)
    text(frame, px, inner.y, truncate(url || deploy.url, pw), {
      fg: TEXT,
      bg: SURFACE,
      underline: Boolean(url),
      link: url || undefined,
    })
    const stateText = isInFlight(deploy.readyState)
      ? `${spinnerFrame(frame.time)} ${statusLabel(deploy.readyState)}`
      : `${checkMark({ id: deploy.id, readyState: deploy.readyState }, frame.time)} ${statusLabel(deploy.readyState)}`
    text(frame, px, inner.y + 1, truncate(stateText, pw), {
      fg: checkColor(deploy.readyState),
      bg: SURFACE,
      bold: true,
    })
    const meta = [
      shortSha(deploy.commitSha),
      deploy.commitMessage,
      deploy.creator,
      deploy.createdAt ? timeAgo(deploy.createdAt, now) : "",
    ]
      .filter(Boolean)
      .join("  ·  ")
    text(frame, px, inner.y + 2, truncate(meta, pw), { fg: MUTED, bg: SURFACE })
    if (overview.productionError) {
      text(frame, px, inner.y + 3, truncate(overview.productionError, pw), {
        ...frame.theme.destructive,
        bg: SURFACE,
      })
    }
    if (isInFlight(deploy.readyState)) {
      frame.animate()
    }
  }

  const [analytics, observability, domains] = split(cards, "columns", [-1, -1, -1], 1)
  const analyticsLines = overview.analytics.error
    ? [overview.analytics.error]
    : [
        `${formatCount(overview.analytics.visitors)} visitors`,
        `${formatCount(overview.analytics.pageviews)} page views`,
      ]
  const observabilityLines = overview.observability.error
    ? [overview.observability.error]
    : [`${formatCount(overview.observability.errors)} errors (24h)`]
  const domainLines = overview.domains.error
    ? [overview.domains.error]
    : overview.domains.names.length
      ? overview.domains.names.slice(0, Math.max(1, domains.rows - 3))
      : ["No domains"]
  drawCard(frame, analytics, "Analytics", analyticsLines)
  drawCard(frame, observability, "Observability", observabilityLines)
  drawCard(frame, domains, "Domains", domainLines)

  if (session.state.notice) {
    text(
      frame,
      rest.x + 1,
      rest.y + rest.rows - 1,
      truncate(session.state.notice, rest.columns - 2),
      {
        fg: AMBER,
      },
    )
  } else if (session.state.overviewLoading) {
    text(frame, rest.x + 1, rest.y + rest.rows - 1, truncate("Refreshing…", rest.columns - 2), {
      fg: MUTED,
    })
  }

  const url = productionUrl(session)
  Dialog.Root(
    frame,
    {
      id: "project-menu",
      title: "Project",
      open: session.state.menuOpen,
      onOpenChange: (open) => {
        session.state.menuOpen = open
      },
    },
    (root) =>
      Dialog.Content(
        root,
        { x: header.x + header.columns - 28, y: header.y + 1, columns: 26, rows: 5 },
        () => {
          const items = [
            { value: "visit", label: "Visit" },
            { value: "copy", label: "Copy URL" },
          ]
          Listbox.Root(
            frame,
            {
              id: "project-menu-items",
              label: "Project menu",
              items,
              onValueChange: (value) => {
                if (!url && (value === "visit" || value === "copy")) {
                  session.copyProductionUrl(frame.copy)
                  return
                }
                session.copyProductionUrl(frame.copy)
              },
            },
            (list) =>
              Listbox.Content(list, {
                x: header.x + header.columns - 26,
                y: header.y + 2,
                columns: 22,
                rows: 2,
              }),
          )
        },
      ),
  )
}

export { drawOverview, productionUrl }
