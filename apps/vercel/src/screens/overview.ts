import { Button, Dialog, drawBox, type Frame, Listbox, paint, split, text, truncate } from "tui"
import { drawSidebar, drawSidebarEdge, SIDEBAR_COLUMNS, teamLabel } from "../chrome.ts"
import { formatCount, isInFlight, shortSha, spinnerFrame, statusLabel, timeAgo } from "../format.ts"
import type { Session } from "../session.ts"
import { checkColor, checkMark } from "./projects.ts"
import { BORDER, MUTED, PAGE, SURFACE, TEXT } from "../theme.ts"

const MENU_ITEMS = [
  { value: "favorite", label: "Add Favorite" },
  { value: "logs", label: "View Logs" },
  { value: "domains", label: "Manage Domains" },
  { value: "transfer", label: "Transfer Project" },
  { value: "settings", label: "Settings" },
  { value: "import", label: "Import Directory" },
  { value: "git", label: "View Git Repository" },
]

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
    style: frame.styles.style({ fg: BORDER, bg: SURFACE }),
  })
  const x = inner.x + 1
  const width = Math.max(0, inner.columns - 2)
  text(frame, x, inner.y, truncate(title, width), { fg: MUTED, bg: SURFACE })
  lines.forEach((line, index) => {
    if (index + 1 < inner.rows) {
      text(frame, x, inner.y + 1 + index, truncate(line, width), {
        fg: TEXT,
        bg: SURFACE,
        bold: index === 0,
      })
    }
  })
}

/**
 * Project overview: sidebar with Overview selected, production, menu, lower cards.
 * @experimental
 */
function drawOverview(frame: Frame, session: Session) {
  paint(frame, frame.rect, { bg: PAGE })
  const overview = session.state.overview
  if (!overview) {
    return
  }
  const now = Date.now()
  const [side, edge, main] = split(frame.rect, "columns", [SIDEBAR_COLUMNS, 1, -1], 0)
  drawSidebar(frame, side, session, "overview")
  drawSidebarEdge(frame, edge)
  const pad = main.columns > 40 ? 2 : 1
  const page = {
    x: main.x + pad,
    y: main.y,
    columns: Math.max(0, main.columns - pad * 2),
    rows: main.rows,
  }
  const [header, rest] = split(page, "rows", [2, -1])
  const menuWidth = 3
  const crumb = `${teamLabel(session)} / ${overview.project.name}`
  text(frame, header.x, header.y, truncate(crumb, Math.max(0, header.columns - menuWidth - 1)), {
    fg: TEXT,
    bg: PAGE,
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
      Button.Content(
        root,
        {
          x: header.x + header.columns - menuWidth,
          y: header.y,
          columns: menuWidth,
          rows: 1,
        },
        (btn) => {
          text(btn.frame, btn.rect.x, btn.rect.y, "···", {
            fg: MUTED,
            bg: PAGE,
            bold: btn.focused,
          })
        },
      ),
  )

  const [production, cards] = split(rest, "rows", [8, { grow: 1, min: 5, max: 9 }], 1)
  paint(frame, production, { bg: SURFACE })
  const inner = drawBox(frame.cells, production, {
    style: frame.styles.style({ fg: BORDER, bg: SURFACE }),
  })
  const px = inner.x + 1
  const pw = Math.max(0, inner.columns - 2)
  text(frame, px, inner.y, truncate("Production", pw), { fg: MUTED, bg: SURFACE })
  const deploy = overview.production
  if (overview.productionError && !deploy) {
    text(frame, px, inner.y + 2, truncate(overview.productionError, pw), {
      ...frame.theme.destructive,
      bg: SURFACE,
    })
  } else if (!deploy) {
    text(frame, px, inner.y + 2, truncate("No production deployment.", pw), {
      fg: MUTED,
      bg: SURFACE,
    })
  } else {
    const url = productionUrl(session)
    text(frame, px, inner.y + 2, truncate(url || deploy.url, pw), {
      fg: TEXT,
      bg: SURFACE,
      underline: Boolean(url),
      link: url || undefined,
      bold: true,
    })
    const stateText = isInFlight(deploy.readyState)
      ? `${spinnerFrame(frame.time)} ${statusLabel(deploy.readyState)}`
      : `${checkMark({ id: deploy.id, readyState: deploy.readyState }, frame.time)} ${statusLabel(deploy.readyState)}`
    text(frame, px, inner.y + 3, truncate(stateText, pw), {
      fg: checkColor(deploy.readyState),
      bg: SURFACE,
      bold: true,
    })
    const meta = [shortSha(deploy.commitSha), deploy.commitMessage, deploy.creator]
      .filter(Boolean)
      .join("  ·  ")
    if (meta) {
      text(frame, px, inner.y + 4, truncate(meta, pw), { fg: MUTED, bg: SURFACE })
    }
    if (deploy.createdAt) {
      text(frame, px, inner.y + 5, truncate(timeAgo(deploy.createdAt, now), pw), {
        fg: MUTED,
        bg: SURFACE,
      })
    }
    if (overview.productionError) {
      text(frame, px, inner.y + 6, truncate(overview.productionError, pw), {
        ...frame.theme.destructive,
        bg: SURFACE,
      })
    }
    if (isInFlight(deploy.readyState)) {
      frame.animate()
    }
  }

  const [observability, analytics, domains] = split(cards, "columns", [-1, -1, -1], 1)
  const observabilityLines = overview.observability.error
    ? [overview.observability.error]
    : [`${formatCount(overview.observability.errors)} errors (24h)`]
  const analyticsLines = overview.analytics.error
    ? [overview.analytics.error]
    : [
        `${formatCount(overview.analytics.visitors)} visitors`,
        `${formatCount(overview.analytics.pageviews)} page views`,
      ]
  const domainLines = overview.domains.error
    ? [overview.domains.error]
    : overview.domains.names.length
      ? overview.domains.names.slice(0, Math.max(1, domains.rows - 3))
      : ["No domains"]
  drawCard(frame, observability, "Observability", observabilityLines)
  drawCard(frame, analytics, "Analytics", analyticsLines)
  drawCard(frame, domains, "Domains", domainLines)

  if (session.state.notice) {
    text(frame, page.x, page.y + page.rows - 1, truncate(session.state.notice, page.columns), {
      fg: MUTED,
      bg: PAGE,
    })
  } else if (session.state.overviewLoading) {
    text(frame, page.x, page.y + page.rows - 1, truncate("Refreshing…", page.columns), {
      fg: MUTED,
      bg: PAGE,
    })
  }

  Dialog.Root(
    frame,
    {
      id: "project-menu",
      title: "",
      open: session.state.menuOpen,
      onOpenChange: (open) => {
        session.state.menuOpen = open
      },
    },
    (root) =>
      Dialog.Content(
        root,
        {
          x: header.x + Math.max(0, header.columns - 28),
          y: header.y + 1,
          columns: 26,
          rows: MENU_ITEMS.length + 2,
        },
        () => {
          Listbox.Root(
            frame,
            {
              id: "project-menu-items",
              label: "Project menu",
              items: MENU_ITEMS,
              onValueChange: (value) => {
                session.runMenuAction(value, frame.copy)
              },
            },
            (list) =>
              Listbox.Content(list, {
                x: header.x + Math.max(0, header.columns - 26),
                y: header.y + 2,
                columns: 22,
                rows: MENU_ITEMS.length,
              }),
          )
        },
      ),
  )
}

export { drawOverview, MENU_ITEMS, productionUrl }
