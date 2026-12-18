import assert from "node:assert/strict"
import { test } from "node:test"
import { createDataClock } from "../src/clocks.ts"

test("the data clock ticks on its interval and not from animation", () => {
  const ticks: number[] = []
  const captured = { tick: null as (() => void) | null, cleared: false }
  const clock = createDataClock(
    () => {
      ticks.push(1)
    },
    60_000,
    {
      setInterval(next) {
        captured.tick = next
        return 1 as unknown as ReturnType<typeof setInterval>
      },
      clearInterval() {
        captured.cleared = true
        captured.tick = null
      },
    },
  )
  clock.start()
  assert.equal(ticks.length, 0)
  captured.tick?.()
  assert.equal(ticks.length, 1)
  clock.stop()
  assert.equal(captured.cleared, true)
})
