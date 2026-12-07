export function assignGuessingTargets(playerIds: readonly string[], roundNumber: number): Map<string, string> {
  if (!Number.isSafeInteger(roundNumber) || roundNumber < 1) throw new Error('Invalid round number')
  if (new Set(playerIds).size !== playerIds.length) throw new Error('Duplicate guessing participant')
  if (playerIds.length < 2) return new Map()

  const offset = 1 + ((roundNumber - 1) % (playerIds.length - 1))
  return new Map(playerIds.map((playerId, index) => [
    playerId,
    playerIds[(index + offset) % playerIds.length],
  ]))
}
