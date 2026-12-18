import { Button, drawBox, type Frame, Listbox, paint, split, text, truncate, widthOf } from "tui"
import { drawSidebar, drawSidebarEdge, drawTopBar, SIDEBAR_COLUMNS } from "../chrome.ts"
import { formatCount, hostOf, isInFlight, shortSha, spinnerFrame, statusLabel } from "../format.ts"
import type { Session } from "../session.ts"
import { checkColor, checkMark } from "./projects.ts"
import { BORDER, HAIRLINE, MUTED, PAGE, RAISED, SURFACE, TEXT } from "../theme.ts"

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

function labeled(
  frame: Frame,
  x: number,
  y: number,
  label: string,
  value: string,
  width: number,
  fg: `#${string}` = TEXT,
) {
  const labelWidth = 12
  text(frame, x, y, truncate(label, labelWidth), { fg: MUTED, bg: SURFACE })
  text(frame, x + labelWidth, y, truncate(value, Math.max(0, width - labelWidth)), {
    fg,
    bg: SURFACE,
  })
}

function drawMetricCard(
  frame: Frame,
  rect: ReturnType<typeof split>[0],
  title: string,
  range: string,
  rows: { label: string; value: string }[],
) {
  if (rect.columns < 8 || rect.rows < 3) {
    return
  }
  paint(frame, rect, { bg: SURFACE })
  const inner = drawBox(frame.cells, rect, {
    style: frame.styles.style({ fg: BORDER, bg: SURFACE }),
  })
  const x = inner.x + 1
  const width = Math.max(0, inner.columns - 2)
  text(frame, x, inner.y, truncate(title, Math.max(0, width - range.length - 1)), {
    fg: TEXT,
    bg: SURFACE,
    bold: true,
  })
  if (range) {
    text(frame, x + Math.max(0, width - widthOf(range)), inner.y, range, {
      fg: MUTED,
      bg: SURFACE,
    })
  }
  rows.forEach((row, index) => {
    const y = inner.y + 2 + index * 2
    if (y >= inner.y + inner.rows) {
      return
    }
    text(frame, x, y, truncate(row.label, width), { fg: MUTED, bg: SURFACE })
    if (y + 1 < inner.y + inner.rows) {
      text(frame, x, y + 1, truncate(row.value, width), { fg: TEXT, bg: SURFACE, bold: true })
    }
  })
}

function drawDomainCard(
  frame: Frame,
  rect: ReturnType<typeof split>[0],
  names: string[],
  error: string,
) {
  if (rect.columns < 8 || rect.rows < 3) {
    return
  }
  paint(frame, rect, { bg: SURFACE })
  const inner = drawBox(frame.cells, rect, {
    style: frame.styles.style({ fg: BORDER, bg: SURFACE }),
  })
  const x = inner.x + 1
  const width = Math.max(0, inner.columns - 2)
  text(frame, x, inner.y, truncate("Domains", width), { fg: TEXT, bg: SURFACE, bold: true })
  if (error) {
    text(frame, x, inner.y + 2, truncate(error, width), { ...frame.theme.destructive, bg: SURFACE })
    return
  }
  const list = names.length ? names : ["No domains"]
  list.slice(0, Math.max(1, inner.rows - 2)).forEach((name, index) => {
    text(frame, x, inner.y + 2 + index, truncate(name, width), { fg: TEXT, bg: SURFACE })
  })
}

/**
 * Project overview: labeled Production fields, capture-like cards, menu below the top bar.
 * @experimental
 */
function drawOverview(frame: Frame, session: Session) {
  paint(frame, frame.rect, { bg: PAGE })
  const overview = session.state.overview
  if (!overview) {
    return
  }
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
  const menuRows = session.state.menuOpen ? MENU_ITEMS.length + 3 : 0
  const parts = session.state.menuOpen
    ? split(page, "rows", [2, menuRows, 9, { grow: 1, min: 5, max: 9 }])
    : split(page, "rows", [2, 9, { grow: 1, min: 5, max: 9 }])
  const top = parts[0]
  const menuSlot = session.state.menuOpen ? parts[1] : null
  const production = session.state.menuOpen ? parts[2] : parts[1]
  const cards = session.state.menuOpen ? parts[3] : parts[2]
  if (!top || !production || !cards) {
    return
  }
  drawTopBar(frame, top, overview.project.name)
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
          x: top.x + top.columns - 3,
          y: top.y,
          columns: 3,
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

  if (menuSlot) {
    const box = {
      x: menuSlot.x + Math.max(0, menuSlot.columns - 26),
      y: menuSlot.y,
      columns: Math.min(26, menuSlot.columns),
      rows: menuSlot.rows,
    }
    paint(frame, box, { bg: RAISED })
    const inner = drawBox(frame.cells, box, {
      style: frame.styles.style({ fg: BORDER, bg: RAISED }),
    })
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
        Listbox.Content(list, inner, (content) => {
          let y = inner.y
          for (const item of MENU_ITEMS) {
            if (item.value === "import" && y < inner.y + inner.rows) {
              text(frame, inner.x + 1, y, "─".repeat(Math.max(0, inner.columns - 2)), {
                fg: HAIRLINE,
                bg: RAISED,
              })
              y += 1
            }
            if (y >= inner.y + inner.rows) {
              break
            }
            const rect = { x: inner.x, y, columns: inner.columns, rows: 1 }
            Listbox.Item(
              content,
              rect,
              (row) => {
                const on = item.value === content.api.current()
                const bg = on ? SURFACE : RAISED
                paint(row.frame, rect, { bg })
                text(
                  row.frame,
                  rect.x + 1,
                  rect.y,
                  truncate(item.label, Math.max(0, rect.columns - 4)),
                  {
                    fg: TEXT,
                    bg,
                  },
                )
                if (item.value === "favorite" && rect.columns >= 3) {
                  text(row.frame, rect.x + rect.columns - 2, rect.y, "★", { fg: MUTED, bg })
                }
              },
              item,
            )
            y += 1
          }
        }),
    )
  }

  paint(frame, production, { bg: SURFACE })
  const inner = drawBox(frame.cells, production, {
    style: frame.styles.style({ fg: BORDER, bg: SURFACE }),
  })
  const px = inner.x + 1
  const pw = Math.max(0, inner.columns - 2)
  text(frame, px, inner.y, truncate("Production Deployment", pw), {
    fg: TEXT,
    bg: SURFACE,
    bold: true,
  })
  const deploy = overview.production
  if (overview.productionError && !deploy) {
    text(frame, px, inner.y + 2, truncate(overview.productionError, pw), {
      ...frame.theme.destructive,
      bg: SURFACE,
    })
  } else if (!deploy) {
    labeled(frame, px, inner.y + 2, "Deployment", "No production deployment.", pw)
  } else {
    const url = productionUrl(session)
    labeled(frame, px, inner.y + 2, "Deployment", url ? hostOf(url) : deploy.url, pw)
    const domainNames = overview.domains.names.length
      ? overview.domains.names.join("  ")
      : hostOf(url || deploy.url)
    labeled(frame, px, inner.y + 3, "Domains", domainNames || "—", pw)
    const stateText = isInFlight(deploy.readyState)
      ? `${spinnerFrame(frame.time)} ${statusLabel(deploy.readyState)}`
      : `${checkMark({ id: deploy.id, readyState: deploy.readyState }, frame.time)} ${statusLabel(deploy.readyState)}`
    labeled(frame, px, inner.y + 4, "Status", stateText, pw, checkColor(deploy.readyState))
    const source = [shortSha(deploy.commitSha), deploy.commitMessage].filter(Boolean).join("  ")
    labeled(frame, px, inner.y + 5, "Source", source || "—", pw)
    if (overview.productionError && inner.y + 6 < inner.y + inner.rows) {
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
  drawMetricCard(
    frame,
    observability,
    "Observability",
    "24h",
    overview.observability.error
      ? [{ label: "Error", value: overview.observability.error }]
      : [{ label: "Errors", value: formatCount(overview.observability.errors) }],
  )
  drawMetricCard(
    frame,
    analytics,
    "Analytics",
    "1w",
    overview.analytics.error
      ? [{ label: "Error", value: overview.analytics.error }]
      : [
          { label: "Visitors", value: formatCount(overview.analytics.visitors) },
          { label: "Page views", value: formatCount(overview.analytics.pageviews) },
        ],
  )
  drawDomainCard(frame, domains, overview.domains.names, overview.domains.error)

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
}

export { drawOverview, MENU_ITEMS, productionUrl }
