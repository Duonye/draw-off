// Allow normal UI bursts while bounding repeated work from one connection.
const BURST = 40
const REQUESTS_PER_SECOND = 20

export function createRequestRateLimit(now: () => number = () => performance.now()) {
  let tokens = BURST
  let last = now()
  return () => {
    const current = now()
    tokens = Math.min(BURST, tokens + Math.max(0, current - last) * REQUESTS_PER_SECOND / 1000)
    last = Math.max(last, current)
    if (tokens < 1) return false
    tokens -= 1
    return true
  }
}
