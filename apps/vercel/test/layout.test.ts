import assert from "node:assert/strict"
import { test } from "node:test"
import { createTestApp } from "tui"
import { createDashboard } from "../src/app.ts"
import { MENU_ITEMS } from "../src/screens/overview.ts"
import { TEAM_NAV } from "../src/chrome.ts"
import { memoryFs, mockApi, sampleProject } from "./helpers.ts"

function screenOf(app: ReturnType<typeof createTestApp>) {
  return app.screen().join("\n")
}

function mount() {
  const { api } = mockApi([sampleProject("docs"), sampleProject("api")])
  const dashboard = createDashboard({
    env: { VERCEL_TOKEN: "test-token" },
    homedir: "/tmp",
    fs: memoryFs().fs,
    platform: "linux",
    api,
  })
  const app = createTestApp({
    columns: 110,
    rows: 32,
    ...dashboard.appOptions,
  })
  dashboard.attach(() => {
    app.frame.redraw()
    app.settle()
  })
  return { dashboard, app }
}

const OMIT_LIST = [
  "Create New",
  "Onboard Your Agent",
  "Filter",
  "Agent",
  "Usage",
  "ship it",
  "abcdef",
  "ago",
]

const OMIT_OVERVIEW = [
  "Open in v0",
  "Instant Rollback",
  "Deployment Settings",
  "Active Branches",
  "Recent Previews",
  "push to the main",
]

test("the project list paints the dashboard capture layout", async () => {
  const { dashboard, app } = mount()
  await dashboard.bootstrap()
  const screen = screenOf(app)
  assert.match(screen, /▲/)
  assert.match(screen, /jseramntech/)
  assert.match(screen, /Hobby/)
  assert.match(screen, /Find/)
  assert.match(screen, /neocomfe-8762/)
  assert.doesNotMatch(screen, /█▀▄/)
  for (const item of TEAM_NAV) {
    assert.match(screen, new RegExp(item.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
  }
  assert.match(screen, /All Projects/)
  assert.match(screen, /Overview/)
  assert.match(screen, /Search Projects/)
  assert.match(screen, /docs/)
  assert.match(screen, /docs\.vercel\.app/)
  assert.match(screen, /api/)
  assert.match(screen, /✓/)
  for (const extra of OMIT_LIST) {
    assert.doesNotMatch(screen, new RegExp(extra.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
  }
  dashboard.stop()
})

test("the overview paints production, cards, and the project menu", async () => {
  const { dashboard, app } = mount()
  await dashboard.bootstrap()
  await dashboard.session.openProject("prj_docs")
  let screen = screenOf(app)
  assert.match(screen, /Overview/)
  assert.match(screen, /Production Deployment/)
  assert.match(screen, /Deployment/)
  assert.match(screen, /Status/)
  assert.match(screen, /Source/)
  assert.match(screen, /Observability/)
  assert.match(screen, /Analytics/)
  assert.match(screen, /Visitors/)
  assert.match(screen, /Domains/)
  assert.match(screen, /docs\.vercel\.app/)
  for (const extra of OMIT_OVERVIEW) {
    assert.doesNotMatch(screen, new RegExp(extra.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
  }
  const dots = app.find("···")
  assert.ok(dots)
  app.click(dots.x, dots.y)
  screen = screenOf(app)
  for (const item of MENU_ITEMS) {
    assert.match(screen, new RegExp(item.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
  }
  assert.match(screen, /Production Deployment/)
  assert.match(screen, /Deployment/)
  assert.doesNotMatch(screen, /Open in v0/)
  dashboard.stop()
})
