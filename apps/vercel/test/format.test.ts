import assert from "node:assert/strict"
import { test } from "node:test"
import {
  formatCount,
  hostOf,
  isInFlight,
  logoColor,
  matchesQuery,
  projectLetter,
  shortSha,
  spinnerFrame,
  statusLabel,
  timeAgo,
} from "../src/format.ts"

test("status labels and in-flight states", () => {
  assert.equal(statusLabel("READY"), "Ready")
  assert.equal(statusLabel("BUILDING"), "Building")
  assert.equal(isInFlight("BUILDING"), true)
  assert.equal(isInFlight("READY"), false)
  assert.equal(isInFlight("ERROR"), false)
})

test("time ago, counts, sha, search", () => {
  const now = 1_700_000_000_000
  assert.equal(timeAgo(now - 5_000, now), "5s ago")
  assert.equal(timeAgo(now - 120_000, now), "2m ago")
  assert.equal(formatCount(null), "—")
  assert.equal(formatCount(12), "12")
  assert.equal(formatCount(1200), "1.2k")
  assert.equal(shortSha("abcdef123456"), "abcdef1")
  assert.equal(matchesQuery("docs-site", "DOC"), true)
  assert.equal(matchesQuery("docs-site", "zzz"), false)
  assert.equal(spinnerFrame(0).length, 1)
})

test("project letter and logo color", () => {
  assert.equal(projectLetter("docs"), "D")
  assert.equal(projectLetter(""), "?")
  assert.match(logoColor("docs"), /^#[0-9a-f]{6}$/)
  assert.equal(hostOf("https://docs.vercel.app"), "docs.vercel.app")
})
