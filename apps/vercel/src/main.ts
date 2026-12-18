#!/usr/bin/env node
import { runApp } from "tui"
import { createDashboard } from "./app.ts"

const help = process.argv.includes("--help") || process.argv.includes("-h")
if (help) {
  process.stdout.write(`vercel-tui 0.1.1

A Vercel dashboard in the terminal.

  node apps/vercel/src/main.ts
  pnpm --filter vercel-tui start

Uses VERCEL_TOKEN, a token stored by this app, or the Vercel CLI auth.json.
If none of those exist, it asks for a token and stores it.

  --help   Show this message
`)
  process.exit(0)
}

const dashboard = createDashboard()
const app = runApp(dashboard.appOptions)
dashboard.attach(() => {
  app.redraw()
})
await dashboard.bootstrap()
const code = await app.done()
dashboard.stop()
process.exit(code === 130 ? 0 : code)
