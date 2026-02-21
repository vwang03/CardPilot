import { NextRequest, NextResponse } from "next/server"
import {
  classifyCategoryWithAi,
  type CardCategory,
  type CategoryPrediction
} from "@cardpilot/shared"
import { getServerSupabaseAdminClient, getServerSupabaseAuthClient } from "../../../lib/server-supabase"

type ResolvePayload = {
  domain?: string
  pageText?: string
  mcc?: string | number
}

type AuthState = {
  userId: string | null
  authSource: "bearer" | "api_key" | "none"
}

type RateLimitState = {
  count: number
  resetAt: number
}

const RATE_LIMIT_WINDOW_MS = 60_000
const RATE_LIMIT_MAX = 60
const RATE_LIMIT_STATE = new Map<string, RateLimitState>()
const CATEGORY_VALUES: CardCategory[] = ["travel", "dining", "grocery", "gas", "drugstore", "online_retail", "other"]
const CACHE_WRITEBACK_THRESHOLD = 0.8
const DEFAULT_CATEGORY: CategoryPrediction = {
  category: "other",
  confidence: 0.45,
  source: "ai"
}

function normalizeDomain(domain: string): string {
  return domain.trim().toLowerCase().replace(/^www\./, "")
}

function parseMccCode(value: unknown): number | null {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number.parseInt(value.trim(), 10)
        : Number.NaN

  if (!Number.isInteger(parsed)) return null
  if (parsed < 1_000 || parsed > 9_999) return null
  return parsed
}

function mapMccToCategory(mcc: number): CardCategory {
  if ((mcc >= 3000 && mcc <= 3999) || mcc === 4112 || mcc === 4121 || mcc === 4511 || mcc === 4722 || mcc === 4789) {
    return "travel"
  }

  if (mcc === 5811 || mcc === 5812 || mcc === 5813 || mcc === 5814) {
    return "dining"
  }

  if (mcc === 5411 || mcc === 5422 || mcc === 5441 || mcc === 5451 || mcc === 5462 || mcc === 5499) {
    return "grocery"
  }

  if (mcc === 5172 || mcc === 5541 || mcc === 5542 || mcc === 5983) {
    return "gas"
  }

  if (mcc === 5122 || mcc === 5912) {
    return "drugstore"
  }

  if (mcc === 5964 || mcc === 5965 || mcc === 5966 || mcc === 5967 || mcc === 5968 || mcc === 5969) {
    return "online_retail"
  }

  return "other"
}

function predictionFromMcc(mcc: number): CategoryPrediction {
  const category = mapMccToCategory(mcc)
  return {
    category,
    confidence: category === "other" ? 0.62 : 0.9,
    source: "mcc_api"
  }
}

function isCardCategory(value: unknown): value is CardCategory {
  return typeof value === "string" && CATEGORY_VALUES.includes(value as CardCategory)
}

function normalizePrediction(input: unknown): CategoryPrediction | null {
  if (!input || typeof input !== "object") return null

  const raw = input as Partial<CategoryPrediction>
  if (!isCardCategory(raw.category)) return null

  const confidenceNumber = typeof raw.confidence === "number" ? raw.confidence : Number(raw.confidence)
  if (!Number.isFinite(confidenceNumber)) return null

  const source = raw.source
  const safeSource =
    source === "ai" ||
    source === "mcc_api" ||
    source === "override" ||
    source === "cache"
      ? source
      : "ai"

  return {
    category: raw.category,
    confidence: Math.max(0, Math.min(1, confidenceNumber)),
    source: safeSource
  }
}

async function authenticateRequest(request: NextRequest): Promise<AuthState> {
  const configuredApiKey = process.env.CATEGORY_RESOLVE_API_KEY
  const apiKey = request.headers.get("x-cardpilot-api-key")
  if (configuredApiKey && apiKey && apiKey === configuredApiKey) {
    return { userId: "api_key", authSource: "api_key" }
  }

  const authHeader = request.headers.get("authorization")
  const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.slice("Bearer ".length) : null
  if (bearerToken) {
    const authClient = getServerSupabaseAuthClient()
    if (authClient) {
      const { data, error } = await authClient.auth.getUser(bearerToken)
      if (!error && data.user) {
        return { userId: data.user.id, authSource: "bearer" }
      }
    }
  }

  return { userId: null, authSource: "none" }
}

function rateLimitKey(request: NextRequest, authState: AuthState): string {
  if (authState.userId) return authState.userId
  const forwardedFor = request.headers.get("x-forwarded-for") ?? ""
  const firstIp = forwardedFor.split(",")[0]?.trim()
  if (firstIp) return `ip:${firstIp}`
  return "ip:unknown"
}

function checkRateLimit(key: string): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now()
  const current = RATE_LIMIT_STATE.get(key)

  if (!current || current.resetAt <= now) {
    RATE_LIMIT_STATE.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS })
    return { allowed: true, retryAfterSeconds: 0 }
  }

  if (current.count >= RATE_LIMIT_MAX) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((current.resetAt - now) / 1000)
    }
  }

  current.count += 1
  RATE_LIMIT_STATE.set(key, current)
  return { allowed: true, retryAfterSeconds: 0 }
}

async function readOverride(domain: string): Promise<CategoryPrediction | null> {
  const adminClient = getServerSupabaseAdminClient()
  if (!adminClient) return null

  const { data, error } = await adminClient
    .from("merchant_category_map")
    .select("category, confidence")
    .eq("merchant_domain", domain)
    .eq("source", "override")
    .maybeSingle()

  if (error) return null
  if (!data) return null

  const normalized = normalizePrediction({
    category: data.category,
    confidence: data.confidence,
    source: "override"
  })

  return normalized
}

async function writeBackMerchantMap(domain: string, prediction: CategoryPrediction) {
  if (prediction.source === "override") return
  if (prediction.confidence < CACHE_WRITEBACK_THRESHOLD) return

  const adminClient = getServerSupabaseAdminClient()
  if (!adminClient) return

  await adminClient
    .from("merchant_category_map")
    .upsert(
      {
        merchant_domain: domain,
        merchant_name: domain,
        category: prediction.category,
        confidence: prediction.confidence,
        source: prediction.source === "mcc_api" ? "mcc_api" : "cache"
      },
      { onConflict: "merchant_domain" }
    )
}

async function resolveMccFallback(domain: string): Promise<CategoryPrediction | null> {
  if (!process.env.MCC_FALLBACK_URL) return null

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 1800)

  try {
    const response = await fetch(process.env.MCC_FALLBACK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ domain }),
      signal: controller.signal
    })

    if (!response.ok) {
      return null
    }

    const parsed = await response.json()
    const normalized = normalizePrediction({
      category: parsed?.category,
      confidence: parsed?.confidence,
      source: "mcc_api"
    })

    if (normalized) {
      return normalized
    }

    const fallbackMcc = parseMccCode(parsed?.mcc ?? parsed?.merchantCategoryCode)
    if (fallbackMcc) {
      return predictionFromMcc(fallbackMcc)
    }
    return null
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

export async function POST(request: NextRequest) {
  let payload: ResolvePayload
  try {
    payload = (await request.json()) as ResolvePayload
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  if (!payload.domain || typeof payload.domain !== "string") {
    return NextResponse.json({ error: "domain is required" }, { status: 400 })
  }

  const domain = normalizeDomain(payload.domain)
  const pageText = typeof payload.pageText === "string" ? payload.pageText.slice(0, 20_000) : ""
  const payloadMcc = parseMccCode(payload.mcc)

  const authState = await authenticateRequest(request)
  const requireAuth = process.env.CATEGORY_RESOLVE_REQUIRE_AUTH === "true"
  if (requireAuth && authState.authSource === "none") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const rateKey = rateLimitKey(request, authState)
  const rateResult = checkRateLimit(rateKey)
  if (!rateResult.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded" },
      {
        status: 429,
        headers: {
          "Retry-After": String(rateResult.retryAfterSeconds)
        }
      }
    )
  }

  const override = await readOverride(domain)
  if (override) {
    return NextResponse.json(override)
  }

  if (payloadMcc) {
    const mccPrediction = predictionFromMcc(payloadMcc)
    await writeBackMerchantMap(domain, mccPrediction)
    return NextResponse.json(mccPrediction)
  }

  const aiPrediction = normalizePrediction(
    await classifyCategoryWithAi({
      domain,
      pageText
    })
  )

  let finalPrediction = aiPrediction ?? DEFAULT_CATEGORY

  if (finalPrediction.confidence < 0.6) {
    const mccPrediction = await resolveMccFallback(domain)
    if (mccPrediction) {
      finalPrediction = mccPrediction
    }
  }

  await writeBackMerchantMap(domain, finalPrediction)

  return NextResponse.json(finalPrediction)
}
