import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { PrivateGuessState } from '@draw-off/shared'
import { evaluateAnswer, evaluateRoundGuesses } from './answerEvaluation.js'
import { findPromptDefinition, selectRoundPrompts } from './prompts.js'

const dinosaur = findPromptDefinition('A dinosaur riding a bicycle')!

test('whole-answer matching normalizes case, whitespace and terminal sentence punctuation', () => {
  for (const answer of ['A dinosaur riding a bicycle', '  A DINOSAUR\tRIDING\nA BICYCLE!  ', 'A dinosaur riding a bicycle...?!', 'A dinosaur riding a bicycle…']) {
    assert.equal(evaluateAnswer(dinosaur, answer), 'correct')
  }
})

test('only explicitly registered complete-answer aliases match', () => {
  assert.equal(evaluateAnswer(dinosaur, 'A dinosaur riding a bike'), 'correct')
  assert.equal(evaluateAnswer(dinosaur, 'A dinosaur cycling'), 'needs-review')
  assert.equal(evaluateAnswer(dinosaur, 'Dinosaur on bike'), 'needs-review')
})

test('negation, incomplete descriptions, extra words, reordering and internal punctuation need review', () => {
  for (const answer of ['A dinosaur', 'A dinosaur not riding a bicycle', 'A dinosaur riding a bicycle and a bus', 'A bicycle riding a dinosaur', 'A dinosaur, riding a bicycle', 'A dinosaur riding a bicycl', '', '   ', '...']) {
    assert.equal(evaluateAnswer(dinosaur, answer), 'needs-review')
  }
  assert.equal(evaluateAnswer(undefined, dinosaur.text), 'needs-review')
})

test('Unicode NFC equivalence is supported without stripping accents', () => {
  const prompt = { text: 'A café', aliases: [] }
  assert.equal(evaluateAnswer(prompt, 'A CAFE\u0301!'), 'correct')
  assert.equal(evaluateAnswer(prompt, 'A cafe'), 'needs-review')
})

test('every selected prompt retains its canonical match and explicit aliases', () => {
  const prompts = selectRoundPrompts(24)
  assert.equal(new Set(prompts).size, 24)
  for (const text of prompts) {
    const definition = findPromptDefinition(text)
    assert.ok(definition)
    assert.equal(evaluateAnswer(definition, text), 'correct')
    for (const alias of definition.aliases) assert.equal(evaluateAnswer(definition, alias), 'correct')
  }
})

test('frozen targets determine evaluation, while missing and unavailable stay distinct', () => {
  const drawings = [
    { id: 'dinosaur-art', ownerId: 'artist', image: 'finalized-artwork' },
    { id: 'missing-art', ownerId: 'absent-artist', image: null },
  ]
  const assignments = new Map([
    ['correct-guesser', 'dinosaur-art'], ['ambiguous-guesser', 'dinosaur-art'],
    ['missing-guesser', 'dinosaur-art'], ['empty-guesser', 'dinosaur-art'],
    ['unavailable-guesser', 'missing-art'], ['unknown-target', 'unknown-art'],
  ])
  const prompts = new Map([['artist', dinosaur.text], ['correct-guesser', 'A teapot']])
  const guesses = new Map<string, PrivateGuessState>([
    ['correct-guesser', { status: 'submitted', answer: 'A dinosaur riding a bike' }],
    ['ambiguous-guesser', { status: 'submitted', answer: 'A dinosaur' }],
    ['missing-guesser', { status: 'missing', answer: null }],
    ['empty-guesser', { status: 'submitted', answer: ' ' }],
    ['unavailable-guesser', { status: 'submitted', answer: dinosaur.text }],
    ['unknown-target', { status: 'submitted', answer: dinosaur.text }],
  ])
  const evaluations = evaluateRoundGuesses({ drawings, assignments }, prompts, guesses)
  assert.deepEqual(evaluations.get('correct-guesser'), { drawingId: 'dinosaur-art', ownerId: 'artist', result: 'correct' })
  assert.equal(evaluations.get('ambiguous-guesser')?.result, 'needs-review')
  assert.equal(evaluations.get('missing-guesser')?.result, 'missing')
  assert.equal(evaluations.get('empty-guesser')?.result, 'missing')
  assert.equal(evaluations.get('unavailable-guesser')?.result, 'unavailable')
  assert.equal(evaluations.get('unknown-target')?.result, 'unavailable')
})
