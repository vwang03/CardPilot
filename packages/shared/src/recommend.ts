import { CARD_CATALOG_BY_KEY, CPP_BY_CURRENCY } from "./catalog"
import type { CardCategory, CardScore, RecommendationInput, RecommendationResult } from "./types"

const LOW_CONFIDENCE_THRESHOLD = 0.6

function resolveMultiplier(
  category: CardCategory,
  custom: Partial<Record<CardCategory, number>> | undefined,
  defaults: Partial<Record<CardCategory, number>>
): number {
  if (typeof custom?.[category] === "number") return custom[category]!
  if (typeof defaults[category] === "number") return defaults[category]!
  if (typeof custom?.other === "number") return custom.other!
  if (typeof defaults.other === "number") return defaults.other!
  return 1
}

function scoreCard(category: CardCategory, amount: number, cardKey: string, custom?: Partial<Record<CardCategory, number>>): CardScore | null {
  const card = CARD_CATALOG_BY_KEY.get(cardKey)
  if (!card) return null

  const multiplier = resolveMultiplier(category, custom, card.multipliers)
  const estimatedPoints = amount * multiplier
  const estimatedValueUsd = estimatedPoints * CPP_BY_CURRENCY[card.rewardCurrency]

  return {
    cardKey,
    displayName: card.displayName,
    multiplier,
    estimatedPoints,
    estimatedValueUsd
  }
}

export function recommendCards(input: RecommendationInput): RecommendationResult {
  const amount = input.amount ?? 1

  const scores = input.cards
    .map((card) => scoreCard(input.category, amount, card.cardKey, card.customMultipliers))
    .filter((card): card is CardScore => card !== null)
    .sort((a, b) => {
      if (b.estimatedValueUsd !== a.estimatedValueUsd) {
        return b.estimatedValueUsd - a.estimatedValueUsd
      }
      return b.estimatedPoints - a.estimatedPoints
    })

  if (scores.length === 0) {
    throw new Error("No scorable cards found for user")
  }

  const [top, ...rest] = scores
  const alternatives = rest
    .filter((score) => score.estimatedValueUsd >= top.estimatedValueUsd * 0.9)
    .slice(0, 3)

  return {
    top,
    alternatives,
    lowConfidence: input.confidence < LOW_CONFIDENCE_THRESHOLD
  }
}
