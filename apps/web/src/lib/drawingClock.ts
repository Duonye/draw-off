export function remainingDrawingSeconds(deadline: number, serverTime: number, elapsedMilliseconds: number): number {
  return Math.max(0, Math.ceil((deadline - serverTime - Math.max(0, elapsedMilliseconds)) / 1000))
}
