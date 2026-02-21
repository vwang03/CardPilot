import { NextRequest, NextResponse } from "next/server"
import { classifyCategoryWithAi, heuristicCategoryForDomain } from "@cardpilot/shared"

type ResolvePayload = {
  domain?: string
  pageText?: string
}

const DEFAULT_CATEGORY = {
  category: "other",
  confidence: 0.45,
  source: "heuristic"
} as const

export async function POST(request: NextRequest) {
  let payload: ResolvePayload
  try {
    payload = (await request.json()) as ResolvePayload
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  if (!payload.domain) {
    return NextResponse.json({ error: "domain is required" }, { status: 400 })
  }

  const fromHeuristic = heuristicCategoryForDomain(payload.domain)

  const aiPrediction = await classifyCategoryWithAi({
    domain: payload.domain,
    pageText: payload.pageText ?? ""
  })

  // Optional MCC fallback hook. When configured, call external resolver for uncertain results.
  if (aiPrediction.confidence < 0.6 && process.env.MCC_FALLBACK_URL) {
    try {
      const response = await fetch(process.env.MCC_FALLBACK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: payload.domain })
      })

      if (response.ok) {
        const mcc = (await response.json()) as { category?: string; confidence?: number }
        if (mcc.category && typeof mcc.confidence === "number") {
          return NextResponse.json({
            category: mcc.category,
            confidence: mcc.confidence,
            source: "mcc_api"
          })
        }
      }
    } catch {
      // Continue with local model results.
    }
  }

  return NextResponse.json(aiPrediction ?? fromHeuristic ?? DEFAULT_CATEGORY)
}
