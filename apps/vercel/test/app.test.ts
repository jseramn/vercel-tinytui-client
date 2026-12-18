import assert from "node:assert/strict"
import { test } from "node:test"
import { createTestApp } from "tui"
import { createDashboard } from "../src/app.ts"
import { memoryFs, mockApi, sampleProject } from "./helpers.ts"

function screenOf(app: ReturnType<typeof createTestApp>) {
  return app.screen().join("\n")
}

function mount(options: Parameters<typeof createDashboard>[0], size = { columns: 110, rows: 32 }) {
  const dashboard = createDashboard(options)
  const app = createTestApp({
    columns: size.columns,
    rows: size.rows,
    ...dashboard.appOptions,
  })
  dashboard.attach(() => {
    app.frame.redraw()
    app.settle()
  })
  return { dashboard, app }
}

test("login appears only when no token is on the system", async () => {
  const { fs } = memoryFs()
  const { dashboard, app } = mount({
    env: {},
    homedir: "/home/ada",
    fs,
    platform: "linux",
    api: mockApi().api,
  })
  await dashboard.bootstrap()
  const screen = screenOf(app)
  assert.match(screen, /Vercel/)
  assert.match(screen, /access token/i)
  assert.doesNotMatch(screen, /docs/)
  dashboard.stop()
})

test("a token on the system skips login and loads real projects from the API", async () => {
  const { api } = mockApi([sampleProject("docs"), sampleProject("api")])
  const { dashboard, app } = mount({
    env: { VERCEL_TOKEN: "test-token" },
    homedir: "/tmp",
    fs: memoryFs().fs,
    platform: "linux",
    api,
  })
  await dashboard.bootstrap()
  const screen = screenOf(app)
  assert.match(screen, /Projects/)
  assert.match(screen, /docs/)
  assert.match(screen, /api/)
  assert.doesNotMatch(screen, /Create New/)
  assert.doesNotMatch(screen, /Onboard Your Agent/)
  assert.doesNotMatch(screen, /Access token/)
  dashboard.stop()
})

test("search filters the project list", async () => {
  const { api } = mockApi([sampleProject("docs"), sampleProject("api")])
  const { dashboard, app } = mount({
    env: { VERCEL_TOKEN: "test-token" },
    homedir: "/tmp",
    fs: memoryFs().fs,
    platform: "linux",
    api,
  })
  await dashboard.bootstrap()
  app.type("api")
  const screen = screenOf(app)
  assert.match(screen, /api/)
  assert.doesNotMatch(screen, /docs/)
  dashboard.stop()
})

test("selecting a project opens overview with production and the three cards", async () => {
  const { api } = mockApi([sampleProject("docs")])
  const { dashboard, app } = mount({
    env: { VERCEL_TOKEN: "test-token" },
    homedir: "/tmp",
    fs: memoryFs().fs,
    platform: "linux",
    api,
  })
  await dashboard.bootstrap()
  app.press("tab")
  app.press("enter")
  await dashboard.session.openProject("prj_docs")
  const screen = screenOf(app)
  assert.match(screen, /docs/)
  assert.match(screen, /Production/)
  assert.match(screen, /Analytics/)
  assert.match(screen, /Observability/)
  assert.match(screen, /Domains/)
  assert.doesNotMatch(screen, /Open in v0/)
  assert.doesNotMatch(screen, /Instant Rollback/)
  assert.doesNotMatch(screen, /Active Branches/)
  assert.doesNotMatch(screen, /Recent Previews/)
  dashboard.stop()
})

test("submitting a token stores it and opens the project list", async () => {
  const { fs, files } = memoryFs()
  const { api } = mockApi([sampleProject("shop")])
  const { dashboard, app } = mount({
    env: {},
    homedir: "/home/ada",
    fs,
    platform: "linux",
    api,
  })
  await dashboard.bootstrap()
  app.type("vercel_live_test_token")
  app.press("enter")
  await dashboard.session.submitLogin()
  const screen = screenOf(app)
  assert.match(screen, /shop/)
  const stored = [...files.values()].join("\n")
  assert.match(stored, /vercel_live_test_token/)
  dashboard.stop()
})
