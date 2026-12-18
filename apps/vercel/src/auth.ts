import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir as osHomedir } from "node:os"
import { dirname, join } from "node:path"

/** @experimental */
interface AuthFs {
  existsSync: (path: string) => boolean
  lstatSync: (path: string) => { isDirectory: () => boolean }
  mkdirSync: (path: string, options: { recursive: boolean }) => void
  readFileSync: (path: string, encoding: "utf8") => string
  writeFileSync: (path: string, data: string, options: { mode: number }) => void
}

/** @experimental */
interface AuthEnv {
  [key: string]: string | undefined
}

/** @experimental */
interface AuthHost {
  env?: AuthEnv
  homedir?: string
  fs?: AuthFs
  platform?: string
}

/** @experimental */
interface FoundToken {
  token: string
  source: "env" | "app" | "cli"
}

const APP_DIR = "vercel-tui"
const CLI_DIR = "com.vercel.cli"

function hostOf(host: AuthHost = {}) {
  return {
    env: host.env ?? process.env,
    homedir: host.homedir ?? osHomedir(),
    fs: host.fs ?? {
      existsSync,
      lstatSync,
      mkdirSync,
      readFileSync,
      writeFileSync,
    },
    platform: host.platform ?? process.platform,
  }
}

function isDir(fs: AuthFs, path: string) {
  try {
    return fs.lstatSync(path).isDirectory()
  } catch {
    return false
  }
}

function readJson(fs: AuthFs, path: string) {
  try {
    if (!fs.existsSync(path)) {
      return null
    }
    const parsed: unknown = JSON.parse(fs.readFileSync(path, "utf8"))
    if (!parsed || typeof parsed !== "object") {
      return null
    }
    return parsed as Record<string, unknown>
  } catch {
    return null
  }
}

function tokenFromFile(fs: AuthFs, path: string) {
  const json = readJson(fs, path)
  const token = json?.token
  return typeof token === "string" && token.trim() ? token.trim() : ""
}

/** Directories the Vercel CLI may keep `auth.json` in. */
function cliDataDirs(host: ReturnType<typeof hostOf>) {
  const dirs: string[] = []
  const xdg = host.env.XDG_DATA_HOME
  if (xdg) {
    dirs.push(join(xdg, CLI_DIR))
  }
  if (host.platform === "darwin") {
    dirs.push(join(host.homedir, "Library", "Application Support", CLI_DIR))
  } else if (host.platform === "win32") {
    const appData = host.env.APPDATA
    if (appData) {
      dirs.push(join(appData, "xdg.data", CLI_DIR))
    }
  }
  dirs.push(join(host.homedir, ".local", "share", CLI_DIR))
  dirs.push(join(host.homedir, ".now"))
  return dirs
}

function configHome(host: ReturnType<typeof hostOf>) {
  const xdg = host.env.XDG_CONFIG_HOME
  if (xdg) {
    return xdg
  }
  if (host.platform === "darwin") {
    return join(host.homedir, "Library", "Application Support")
  }
  return join(host.homedir, ".config")
}

/** @experimental */
function appAuthPath(host: AuthHost = {}) {
  return join(configHome(hostOf(host)), APP_DIR, "auth.json")
}

/** @experimental */
function findToken(host: AuthHost = {}) {
  const resolved = hostOf(host)
  const envToken = resolved.env.VERCEL_TOKEN?.trim()
  if (envToken) {
    const found: FoundToken = { token: envToken, source: "env" }
    return found
  }
  const appToken = tokenFromFile(resolved.fs, appAuthPath(host))
  if (appToken) {
    const found: FoundToken = { token: appToken, source: "app" }
    return found
  }
  for (const dir of cliDataDirs(resolved)) {
    const token = tokenFromFile(resolved.fs, join(dir, "auth.json"))
    if (token) {
      const found: FoundToken = { token, source: "cli" }
      return found
    }
  }
  return null
}

/** @experimental */
function storeToken(token: string, host: AuthHost = {}) {
  const resolved = hostOf(host)
  const path = appAuthPath(host)
  resolved.fs.mkdirSync(dirname(path), { recursive: true })
  resolved.fs.writeFileSync(path, `${JSON.stringify({ token: token.trim() }, null, 2)}\n`, {
    mode: 0o600,
  })
  return path
}

/** @experimental */
function findTeamId(host: AuthHost = {}) {
  const resolved = hostOf(host)
  const fromEnv = resolved.env.VERCEL_ORG_ID || resolved.env.VERCEL_TEAM_ID
  if (fromEnv && fromEnv.trim()) {
    return fromEnv.trim()
  }
  for (const dir of cliDataDirs(resolved)) {
    if (!isDir(resolved.fs, dir)) {
      continue
    }
    const json = readJson(resolved.fs, join(dir, "config.json"))
    const current = json?.currentTeam
    if (typeof current === "string" && current.trim()) {
      return current.trim()
    }
  }
  return null
}

export {
  type AuthEnv,
  type AuthFs,
  type AuthHost,
  type FoundToken,
  appAuthPath,
  findTeamId,
  findToken,
  storeToken,
}
