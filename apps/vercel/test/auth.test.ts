import assert from "node:assert/strict"
import { join } from "node:path"
import { test } from "node:test"
import { appAuthPath, findTeamId, findToken, storeToken } from "../src/auth.ts"
import { memoryFs } from "./helpers.ts"

test("VERCEL_TOKEN wins over files", () => {
  const { fs } = memoryFs({
    "/home/ada/.config/vercel-tui/auth.json": JSON.stringify({ token: "file-token" }),
  })
  const found = findToken({
    env: { VERCEL_TOKEN: " env-token " },
    homedir: "/home/ada",
    fs,
    platform: "linux",
  })
  assert.deepEqual(found, { token: "env-token", source: "env" })
})

test("stored app token is used when the environment is empty", () => {
  const { fs } = memoryFs()
  const host = { env: {}, homedir: "/home/ada", fs, platform: "linux" }
  storeToken("stored-token", host)
  const found = findToken(host)
  assert.deepEqual(found, { token: "stored-token", source: "app" })
  assert.equal(appAuthPath(host), join("/home/ada", ".config", "vercel-tui", "auth.json"))
})

test("Vercel CLI auth.json is found on Linux", () => {
  const path = join("/home/ada", ".local", "share", "com.vercel.cli", "auth.json")
  const { fs, dirs } = memoryFs({ [path]: JSON.stringify({ token: "cli-token" }) })
  dirs.add(join("/home/ada", ".local", "share", "com.vercel.cli"))
  const found = findToken({
    env: {},
    homedir: "/home/ada",
    fs,
    platform: "linux",
  })
  assert.deepEqual(found, { token: "cli-token", source: "cli" })
})

test("login is required when nothing is on the system", () => {
  const { fs } = memoryFs()
  assert.equal(findToken({ env: {}, homedir: "/home/ada", fs, platform: "linux" }), null)
})

test("currentTeam comes from the CLI config", () => {
  const dir = join("/home/ada", ".local", "share", "com.vercel.cli")
  const { fs, dirs } = memoryFs({
    [join(dir, "config.json")]: JSON.stringify({ currentTeam: "team_abc" }),
  })
  dirs.add(dir)
  assert.equal(findTeamId({ env: {}, homedir: "/home/ada", fs, platform: "linux" }), "team_abc")
})
