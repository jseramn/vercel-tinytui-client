/** Names, domains, and the Analytics / Observability / Domains cards. */
const CARD_INTERVAL_MS = 60_000

/** @experimental */
interface ClockTimers {
  setInterval: (handler: () => void, ms: number) => ReturnType<typeof setInterval>
  clearInterval: (id: ReturnType<typeof setInterval>) => void
}

/** @experimental */
interface DataClock {
  start: () => void
  stop: () => void
  tick: () => void
}

/**
 * A slow data clock. Animation frames never call this; `view` never fetches.
 * @experimental
 */
function createDataClock(
  tick: () => void,
  intervalMs = CARD_INTERVAL_MS,
  timers: ClockTimers = {
    setInterval,
    clearInterval,
  },
) {
  let id: ReturnType<typeof setInterval> | null = null
  const clock: DataClock = {
    start() {
      if (id !== null) {
        return
      }
      id = timers.setInterval(() => {
        clock.tick()
      }, intervalMs)
      if (id && typeof id === "object" && "unref" in id) {
        id.unref()
      }
    },
    stop() {
      if (id === null) {
        return
      }
      timers.clearInterval(id)
      id = null
    },
    tick,
  }
  return clock
}

export { CARD_INTERVAL_MS, type ClockTimers, type DataClock, createDataClock }
