import { heuristicCategoryForDomain, type CategoryPrediction } from "./merchant"
import type { CardCategory, RecommendationResult } from "./types"

export interface CategoryClassifierInput {
  domain: string
  pageText: string
}

export interface ExplanationGeneratorInput {
  recommendation: RecommendationResult
  category: CardCategory
  confidence: number
}

/**
 * MVP fallback classifier. Replace with an LLM/API call in production.
 */
export async function classifyCategoryWithAi(input: CategoryClassifierInput): Promise<CategoryPrediction> {
  const heuristic = heuristicCategoryForDomain(input.domain)
  if (heuristic.confidence >= 0.75) return { ...heuristic, source: "ai" }

  // Lightweight keyword pass to simulate AI reasoning over page text.
  const text = input.pageText.toLowerCase()
  if (/(flight|hotel|booking|airfare|resort)/.test(text)) return { category: "travel", confidence: 0.82, source: "ai" }
  if (/(restaurant|food|menu|delivery|takeout)/.test(text)) return { category: "dining", confidence: 0.82, source: "ai" }
  if (/(grocery|fresh produce|supermarket)/.test(text)) return { category: "grocery", confidence: 0.8, source: "ai" }
  if (/(fuel|gas station|diesel)/.test(text)) return { category: "gas", confidence: 0.78, source: "ai" }

  return { ...heuristic, source: "ai" }
}

/**
 * MVP fallback explanation generator. Replace with LLM-generated copy in production.
 */
export async function generateExplanationWithAi(input: ExplanationGeneratorInput): Promise<string> {
  const top = input.recommendation.top
  const confidenceLabel = input.confidence < 0.6 ? "low-confidence" : "high-confidence"
  return `${top.displayName} is the strongest ${confidenceLabel} pick for ${input.category}. It returns ${top.multiplier}x, worth about $${top.estimatedValueUsd.toFixed(2)} for this purchase.`
}
