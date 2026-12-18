import assert from "node:assert/strict"
import { test } from "node:test"
import { parseDeployment, parseProject, pollDelayMs } from "../src/api.ts"

test("parseProject reads name, production, and status checks", () => {
  const row = parseProject({
    id: "prj_1",
    name: "docs",
    accountId: "team_1",
    framework: "nextjs",
    targets: {
      production: {
        uid: "dpl_prod",
        url: "docs.vercel.app",
        readyState: "READY",
        createdAt: 1,
        meta: { githubCommitSha: "abc1234ffff", githubCommitMessage: "ship" },
        creator: { username: "ada" },
      },
    },
    link: { type: "github", org: "jseramntech", repo: "docs" },
    latestDeployments: [
      { uid: "dpl_1", readyState: "READY" },
      { uid: "dpl_2", readyState: "ERROR" },
    ],
  })
  assert.equal(row?.name, "docs")
  assert.equal(row?.production?.id, "dpl_prod")
  assert.equal(row?.checks.length, 2)
  assert.equal(row?.checks[1]?.readyState, "ERROR")
  assert.equal(row?.gitUrl, "https://github.com/jseramntech/docs")
})

test("parseDeployment reads git meta", () => {
  const deployment = parseDeployment({
    uid: "dpl_9",
    url: "app.vercel.app",
    readyState: "BUILDING",
    createdAt: 42,
    target: "production",
    meta: { githubCommitSha: "deadbeef", githubCommitMessage: "wip" },
    creator: { username: "lin" },
  })
  assert.equal(deployment?.commitSha, "deadbeef")
  assert.equal(deployment?.creator, "lin")
})

test("poll delay honors Retry-After seconds", () => {
  const headers = new Headers({ "Retry-After": "12" })
  assert.equal(pollDelayMs(headers), 12_000)
})
