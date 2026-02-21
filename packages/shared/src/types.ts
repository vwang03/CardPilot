export type CardCategory =
  | "travel"
  | "dining"
  | "grocery"
  | "gas"
  | "drugstore"
  | "online_retail"
  | "other"

export type RewardCurrency = "UR" | "MR" | "TYP" | "C1" | "CASHBACK"

export type Issuer = "chase" | "amex" | "citi" | "capital_one" | "other"

export interface CardCatalogEntry {
  cardKey: string
  displayName: string
  issuer: Issuer
  network: "visa" | "mastercard" | "amex" | "discover"
  rewardCurrency: RewardCurrency
  multipliers: Partial<Record<CardCategory, number>>
}

export interface UserCard {
  cardKey: string
  nickname?: string
  customMultipliers?: Partial<Record<CardCategory, number>>
}

export interface RecommendationInput {
  category: CardCategory
  confidence: number
  amount?: number
  cards: UserCard[]
}

export interface CardScore {
  cardKey: string
  displayName: string
  multiplier: number
  estimatedPoints: number
  estimatedValueUsd: number
}

export interface RecommendationResult {
  top: CardScore
  alternatives: CardScore[]
  lowConfidence: boolean
}
