import type { VercelApi } from "../src/api.ts"
import type { AuthFs } from "../src/auth.ts"
import type { ProjectRow } from "../src/types.ts"

function memoryFs(seed: Record<string, string> = {}) {
  const files = new Map<string, string>(Object.entries(seed))
  const dirs = new Set<string>()
  const fs: AuthFs = {
    existsSync(path) {
      return files.has(path) || dirs.has(path)
    },
    lstatSync(path) {
      if (dirs.has(path)) {
        return { isDirectory: () => true }
      }
      if (files.has(path)) {
        return { isDirectory: () => false }
      }
      throw new Error(`ENOENT: ${path}`)
    },
    mkdirSync(path) {
      dirs.add(path)
    },
    readFileSync(path) {
      const value = files.get(path)
      if (value === undefined) {
        throw new Error(`ENOENT: ${path}`)
      }
      return value
    },
    writeFileSync(path, data) {
      files.set(path, data)
    },
  }
  return { fs, files, dirs }
}

function sampleProject(name = "docs", readyState = "READY"): ProjectRow {
  return {
    id: `prj_${name}`,
    name,
    accountId: "team_1",
    framework: "nextjs",
    gitUrl: `https://github.com/jseramntech/${name}`,
    checks: [{ id: `dpl_${name}`, readyState }],
    production: {
      id: `dpl_${name}`,
      url: `${name}.vercel.app`,
      readyState,
      createdAt: 1_700_000_000_000,
      target: "production",
      commitSha: "abcdef123456",
      commitMessage: "ship it",
      creator: "ada",
    },
  }
}

function mockApi(projects: ProjectRow[] = [sampleProject("docs"), sampleProject("api")]) {
  const calls = { projects: 0, production: 0, analytics: 0, observability: 0, domains: 0, user: 0 }
  const api: VercelApi = {
    async user() {
      calls.user++
      return { id: "u1", username: "neocomfe-8762", name: "Jose", defaultTeamId: "team_1" }
    },
    async teamName() {
      return "jseramntech"
    },
    async projects() {
      calls.projects++
      return projects
    },
    async production(projectId) {
      calls.production++
      return projects.find((project) => project.id === projectId)?.production ?? null
    },
    async deployment(id) {
      const production = projects.find((project) => project.production?.id === id)?.production
      if (!production) {
        throw new Error("missing deployment")
      }
      return { deployment: production, pollMs: 5_000 }
    },
    async domains(projectId) {
      calls.domains++
      const name = projects.find((project) => project.id === projectId)?.name ?? "app"
      return [`${name}.vercel.app`, `${name}.com`]
    },
    async analytics() {
      calls.analytics++
      return { visitors: 1200, pageviews: 3400 }
    },
    async observability() {
      calls.observability++
      return { errors: 0 }
    },
    watchProduction() {},
  }
  return { api, calls }
}

export { memoryFs, mockApi, sampleProject }
