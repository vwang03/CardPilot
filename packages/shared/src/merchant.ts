import type { CardCategory } from "./types"

export interface CategoryPrediction {
  category: CardCategory
  confidence: number
  source: "heuristic" | "mcc_api" | "ai" | "override" | "cache"
}

const DOMAIN_CATEGORY_RULES: Record<string, CardCategory> = {
  "airbnb.com": "travel",
  "delta.com": "travel",
  "hilton.com": "travel",
  "ubereats.com": "dining",
  "doordash.com": "dining",
  "instacart.com": "grocery",
  "shell.com": "gas",
  "nike.com": "online_retail",
  "wayfair.com": "online_retail",
  "amazon.com": "online_retail",
  "walmart.com": "online_retail",
  "target.com": "online_retail",
  "bestbuy.com": "online_retail",
  "costco.com": "grocery",
  "ebay.com": "online_retail",
  "etsy.com": "online_retail",
  "homedepot.com": "other"
}

export function heuristicCategoryForDomain(domain: string): CategoryPrediction {
  const normalized = domain.toLowerCase().replace(/^www\./, "")
  for (const [knownDomain, category] of Object.entries(DOMAIN_CATEGORY_RULES)) {
    if (normalized.endsWith(knownDomain)) {
      return { category, confidence: 0.75, source: "heuristic" }
    }
  }
  return { category: "other", confidence: 0.45, source: "heuristic" }
}
