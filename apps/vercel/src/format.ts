const DONE = new Set(["READY", "ERROR", "CANCELED", "DELETED"])
const FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"]

/** @experimental */
function isInFlight(readyState: string) {
  return readyState !== "" && !DONE.has(readyState)
}

/** @experimental */
function statusLabel(readyState: string) {
  switch (readyState) {
    case "READY":
      return "Ready"
    case "ERROR":
      return "Error"
    case "BUILDING":
      return "Building"
    case "QUEUED":
      return "Queued"
    case "INITIALIZING":
      return "Initializing"
    case "CANCELED":
      return "Canceled"
    case "DELETED":
      return "Deleted"
    case "":
      return "No production"
    default:
      return readyState
  }
}

/** @experimental */
function timeAgo(at: number, now: number) {
  if (!at) {
    return ""
  }
  const seconds = Math.max(0, Math.floor((now - at) / 1000))
  if (seconds < 60) {
    return `${seconds}s ago`
  }
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) {
    return `${minutes}m ago`
  }
  const hours = Math.floor(minutes / 60)
  if (hours < 48) {
    return `${hours}h ago`
  }
  const days = Math.floor(hours / 24)
  if (days < 60) {
    return `${days}d ago`
  }
  return new Date(at).toISOString().slice(0, 10)
}

/** @experimental */
function formatCount(value: number | null) {
  if (value === null) {
    return "—"
  }
  if (value >= 1_000_000) {
    const millions = value / 1_000_000
    return `${millions >= 10 ? millions.toFixed(0) : millions.toFixed(1)}M`
  }
  if (value >= 1_000) {
    const thousands = value / 1_000
    return `${thousands >= 10 ? thousands.toFixed(0) : thousands.toFixed(1)}k`
  }
  return String(value)
}

/** @experimental */
function shortSha(sha: string | null) {
  if (!sha) {
    return ""
  }
  return sha.slice(0, 7)
}

/** @experimental */
function spinnerFrame(time: number) {
  return FRAMES[Math.floor(time / 80) % FRAMES.length] ?? "⠋"
}

/** @experimental */
function matchesQuery(name: string, query: string) {
  if (!query) {
    return true
  }
  return name.toLowerCase().includes(query.trim().toLowerCase())
}

export { formatCount, isInFlight, matchesQuery, shortSha, spinnerFrame, statusLabel, timeAgo }
