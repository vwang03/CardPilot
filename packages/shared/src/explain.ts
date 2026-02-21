import type { RecommendationResult } from "./types"

export function buildExplanation(result: RecommendationResult, categoryLabel: string): string {
  const top = result.top
  return `${top.displayName} is best for ${categoryLabel} because it gives ${top.multiplier}x, estimated at ${top.estimatedPoints.toFixed(0)} points and $${top.estimatedValueUsd.toFixed(2)} in value.`
}
