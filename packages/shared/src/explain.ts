import type { RecommendationResult } from "./types"
import { CARD_CATALOG_BY_KEY } from "./catalog"
import type { CardCategory } from "./types"

export function buildExplanation(result: RecommendationResult, categoryLabel: string): string {
  const top = result.top
  return `${top.displayName} is best for ${categoryLabel} because it gives ${top.multiplier}x, estimated at ${top.estimatedPoints.toFixed(0)} points and $${top.estimatedValueUsd.toFixed(2)} in value.`
}

export interface ExplanationGeneratorInput {
  recommendation: RecommendationResult
  category: CardCategory
  confidence: number
}

/**
 * Deterministic explanation placeholder used until a production model/API is wired in.
 */
export async function generateExplanationWithAi(input: ExplanationGeneratorInput): Promise<string> {
  const top = input.recommendation.top
  const confidenceLabel = input.confidence < 0.6 ? "low-confidence" : "high-confidence"
  const rewardCurrency = CARD_CATALOG_BY_KEY.get(top.cardKey)?.rewardCurrency
  if (rewardCurrency && rewardCurrency !== "CASHBACK") {
    return `${top.displayName} is the strongest ${confidenceLabel} pick for ${input.category}. It returns ${top.multiplier}x, worth about ${top.estimatedPoints.toFixed(0)} points (~$${top.estimatedValueUsd.toFixed(2)}) for this purchase.`
  }

  return `${top.displayName} is the strongest ${confidenceLabel} pick for ${input.category}. It returns ${top.multiplier}x, worth about $${top.estimatedValueUsd.toFixed(2)} for this purchase.`
}
