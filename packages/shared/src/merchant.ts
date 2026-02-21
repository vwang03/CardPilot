import type { CardCategory } from "./types"

export interface CategoryPrediction {
  category: CardCategory
  confidence: number
  source: "mcc_api" | "ai" | "override" | "cache"
}

export interface CategoryClassifierInput {
  domain: string
  pageText: string
}

/**
 * Deterministic classifier placeholder used until a production model/API is wired in.
 */
export async function classifyCategoryWithAi(input: CategoryClassifierInput): Promise<CategoryPrediction> {
  const text = input.pageText.toLowerCase()
  if (/(flight|hotel|booking|airfare|resort)/.test(text)) return { category: "travel", confidence: 0.82, source: "ai" }
  if (/(restaurant|food|menu|delivery|takeout)/.test(text)) return { category: "dining", confidence: 0.82, source: "ai" }
  if (/(grocery|fresh produce|supermarket)/.test(text)) return { category: "grocery", confidence: 0.8, source: "ai" }
  if (/(fuel|gas station|diesel)/.test(text)) return { category: "gas", confidence: 0.78, source: "ai" }

  return { category: "other", confidence: 0.45, source: "ai" }
}
