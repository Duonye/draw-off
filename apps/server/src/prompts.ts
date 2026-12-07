import { randomInt } from 'node:crypto'

export interface PromptDefinition {
  readonly text: string
  readonly aliases: readonly string[]
}

// Keep complete-answer aliases and prompt definitions on the server.
const PROMPTS = [
  { text: "A dinosaur riding a bicycle", aliases: ["A dinosaur riding a bike"] },
  { text: "An astronaut eating pizza", aliases: [] },
  { text: "A cat driving a bus", aliases: [] },
  { text: "A penguin playing football", aliases: [] },
  { text: "A giraffe wearing a scarf", aliases: [] },
  { text: "An octopus playing the drums", aliases: ["An octopus playing drums"] },
  { text: "A dog flying a kite", aliases: [] },
  { text: "A rabbit baking a cake", aliases: [] },
  { text: "A teapot", aliases: [] },
  { text: "A treasure chest", aliases: [] },
  { text: "A sailboat", aliases: ["A sailing boat"] },
  { text: "A pair of roller skates", aliases: [] },
  { text: "A firefighter climbing a ladder", aliases: [] },
  { text: "A gardener watering flowers", aliases: [] },
  { text: "A musician playing a guitar", aliases: ["A musician playing guitar"] },
  { text: "A chef flipping a pancake", aliases: [] },
  { text: "Building a snowman", aliases: [] },
  { text: "Camping under the stars", aliases: [] },
  { text: "Dancing in the rain", aliases: [] },
  { text: "Surfing on a wave", aliases: [] },
  { text: "A robot walking a tiny dog", aliases: ["A robot walking a very small dog"] },
  { text: "A dragon brushing its teeth", aliases: [] },
  { text: "A snowman relaxing on a beach", aliases: [] },
  { text: "A pirate shopping for groceries", aliases: [] },
] as const satisfies readonly PromptDefinition[]

export function selectRoundPrompts(count: number): string[] {
  if (!Number.isInteger(count) || count < 0 || count > PROMPTS.length) {
    throw new Error('Unable to select enough distinct prompts for this round.')
  }

  const candidates: string[] = PROMPTS.map((prompt) => prompt.text)
  for (let index = 0; index < count; index++) {
    const selected = randomInt(index, candidates.length)
    const previous = candidates[index]
    candidates[index] = candidates[selected]
    candidates[selected] = previous
  }
  return candidates.slice(0, count)
}

export function findPromptDefinition(text: string): PromptDefinition | undefined {
  return PROMPTS.find((prompt) => prompt.text === text)
}
