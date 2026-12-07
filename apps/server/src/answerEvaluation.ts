import type { PrivateGuessState } from '@draw-off/shared'
import { findPromptDefinition, type PromptDefinition } from './prompts.js'

export type GuessEvaluation = 'correct' | 'needs-review' | 'missing' | 'unavailable'

export interface StoredGuessEvaluation {
  drawingId: string | null
  ownerId: string | null
  result: GuessEvaluation
}

function normalizeAnswer(answer: string): string {
  return answer.normalize('NFC').toLowerCase().trim().replace(/\s+/gu, ' ')
    .replace(/[.!?…]+$/u, '').trimEnd()
}

export function evaluateAnswer(prompt: PromptDefinition | undefined, answer: string): 'correct' | 'needs-review' {
  const normalized = normalizeAnswer(answer)
  if (!prompt || !normalized) return 'needs-review'
  return [prompt.text, ...prompt.aliases].some((candidate) => normalizeAnswer(candidate) === normalized)
    ? 'correct' : 'needs-review'
}

export function evaluateRoundGuesses(
  gallery: {
    drawings: ReadonlyArray<{ id: string; ownerId: string; image: string | null }>
    assignments: ReadonlyMap<string, string>
  },
  prompts: ReadonlyMap<string, string>,
  guesses: ReadonlyMap<string, PrivateGuessState>,
): Map<string, StoredGuessEvaluation> {
  const evaluations = new Map<string, StoredGuessEvaluation>()
  for (const [guesserId, guess] of guesses) {
    const assignedId = gallery.assignments.get(guesserId)
    const drawing = gallery.drawings.find((entry) => entry.id === assignedId)
    let result: GuessEvaluation
    if (!drawing || drawing.image === null || guess.status === 'unavailable') result = 'unavailable'
    else if (guess.status !== 'submitted' || !guess.answer?.trim()) result = 'missing'
    else result = evaluateAnswer(findPromptDefinition(prompts.get(drawing.ownerId) ?? ''), guess.answer)
    evaluations.set(guesserId, { drawingId: drawing?.id ?? null, ownerId: drawing?.ownerId ?? null, result })
  }
  return evaluations
}
