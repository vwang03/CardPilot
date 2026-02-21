import { createClient } from "@supabase/supabase-js"

export interface ExtensionAuthConfig {
  supabaseUrl: string
  supabaseAnonKey: string
  appUrl?: string
}

export interface StoredSession {
  accessToken: string
  refreshToken: string
  expiresAt?: number
  userId: string
  email?: string
}

const AUTH_CONFIG_KEY = "authConfig"
const SESSION_KEY = "supabaseSession"

function isAuthConfig(value: unknown): value is ExtensionAuthConfig {
  if (!value || typeof value !== "object") return false
  const typed = value as Partial<ExtensionAuthConfig>
  const hasBase = typeof typed.supabaseUrl === "string" && typeof typed.supabaseAnonKey === "string"
  const appUrlOk = typeof typed.appUrl === "undefined" || typeof typed.appUrl === "string"
  return hasBase && appUrlOk
}

function isStoredSession(value: unknown): value is StoredSession {
  if (!value || typeof value !== "object") return false
  const typed = value as Partial<StoredSession>
  return (
    typeof typed.accessToken === "string" &&
    typeof typed.refreshToken === "string" &&
    typeof typed.userId === "string"
  )
}

export async function setAuthConfig(config: ExtensionAuthConfig) {
  await chrome.storage.local.set({ [AUTH_CONFIG_KEY]: config })
}

export async function getAuthConfig(): Promise<ExtensionAuthConfig | null> {
  const value = await chrome.storage.local.get(AUTH_CONFIG_KEY)
  const config = value[AUTH_CONFIG_KEY] as unknown
  if (!isAuthConfig(config)) return null
  return config
}

export async function setStoredSession(session: StoredSession) {
  await chrome.storage.local.set({ [SESSION_KEY]: session })
}

export async function getStoredSession(): Promise<StoredSession | null> {
  const value = await chrome.storage.local.get(SESSION_KEY)
  const session = value[SESSION_KEY] as unknown
  if (!isStoredSession(session)) return null
  return session
}

export async function clearSession() {
  await chrome.storage.local.remove(SESSION_KEY)
  await chrome.storage.sync.remove("userCards")
}

export async function signInWithEmail(email: string, password: string) {
  const config = await getAuthConfig()
  if (!config) throw new Error("Missing Supabase config in extension popup")

  const client = createClient(config.supabaseUrl, config.supabaseAnonKey)
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error || !data.session || !data.user) {
    throw new Error(error?.message ?? "Unable to sign in")
  }

  await setStoredSession({
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
    expiresAt: data.session.expires_at,
    userId: data.user.id,
    email: data.user.email
  })

  return data.user
}

function parseTokensFromRedirect(redirectUrl: string): {
  accessToken: string
  refreshToken: string
  expiresAt?: number
} {
  const parsed = new URL(redirectUrl)
  const hash = parsed.hash.startsWith("#") ? parsed.hash.slice(1) : parsed.hash
  const params = new URLSearchParams(hash)
  const accessToken = params.get("access_token")
  const refreshToken = params.get("refresh_token")
  const expiresIn = Number(params.get("expires_in"))

  if (!accessToken || !refreshToken) {
    throw new Error("OAuth redirect did not include access or refresh token")
  }

  return {
    accessToken,
    refreshToken,
    expiresAt: Number.isFinite(expiresIn) ? Math.floor(Date.now() / 1000) + expiresIn : undefined
  }
}

async function launchGoogleWebAuth(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    chrome.identity.launchWebAuthFlow(
      {
        url,
        interactive: true
      },
      (callbackUrl) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message))
          return
        }
        if (!callbackUrl) {
          reject(new Error("Google sign-in was cancelled"))
          return
        }
        resolve(callbackUrl)
      }
    )
  })
}

export async function signInWithGoogle() {
  const config = await getAuthConfig()
  if (!config) throw new Error("Missing Supabase config in extension popup")

  const client = createClient(config.supabaseUrl, config.supabaseAnonKey)
  const redirectTo = chrome.identity.getRedirectURL()
  const { data, error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      skipBrowserRedirect: true
    }
  })

  if (error || !data?.url) {
    throw new Error(error?.message ?? "Failed to initialize Google sign-in")
  }

  const callbackUrl = await launchGoogleWebAuth(data.url)
  const tokens = parseTokensFromRedirect(callbackUrl)
  const { data: userData, error: userError } = await client.auth.getUser(tokens.accessToken)
  if (userError || !userData.user) {
    throw new Error(userError?.message ?? "Could not load user after Google sign-in")
  }

  await setStoredSession({
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresAt: tokens.expiresAt,
    userId: userData.user.id,
    email: userData.user.email
  })

  return userData.user
}

export async function fetchAndStoreUserCards() {
  const config = await getAuthConfig()
  const session = await getStoredSession()
  if (!config || !session) throw new Error("Missing auth configuration or session")

  const client = createClient(config.supabaseUrl, config.supabaseAnonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${session.accessToken}`
      }
    }
  })

  const { data: userCardRows, error: userCardsError } = await client
    .from("user_cards")
    .select("card_catalog_id")
    .eq("user_id", session.userId)

  if (userCardsError) throw new Error(userCardsError.message)

  if (!userCardRows || userCardRows.length === 0) {
    await chrome.storage.sync.set({ userCards: [] })
    return []
  }

  const ids = userCardRows.map((row) => row.card_catalog_id)

  const { data: catalogRows, error: catalogError } = await client
    .from("cards_catalog")
    .select("id, card_key")
    .in("id", ids)

  if (catalogError) throw new Error(catalogError.message)

  const mapped = (catalogRows ?? []).map((row) => ({ cardKey: row.card_key }))
  await chrome.storage.sync.set({ userCards: mapped })
  return mapped
}

export async function logRecommendationEvent(payload: {
  merchantName?: string
  merchantDomain: string
  detectedCategory: string
  confidence: number
  recommendedCardKey: string
  alternatives: string[]
}) {
  const config = await getAuthConfig()
  const session = await getStoredSession()
  if (!config || !session) return

  await fetch(`${config.supabaseUrl}/rest/v1/recommendation_events`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: config.supabaseAnonKey,
      Authorization: `Bearer ${session.accessToken}`,
      Prefer: "return=minimal"
    },
    body: JSON.stringify({
      user_id: session.userId,
      merchant_name: payload.merchantName ?? null,
      merchant_domain: payload.merchantDomain,
      detected_category: payload.detectedCategory,
      confidence: payload.confidence,
      recommended_card_key: payload.recommendedCardKey,
      alternatives: payload.alternatives
    })
  })
}
