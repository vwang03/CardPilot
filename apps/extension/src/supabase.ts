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

export type SyncReason = "install" | "startup" | "interval" | "manual" | "popup_signin"

export interface SyncState {
  status: "ok" | "error"
  reason: SyncReason
  syncedAt: number
  syncedCardCount?: number
  error?: string
}

export interface RecommendationEventPayload {
  merchantName?: string
  merchantDomain: string
  detectedCategory: string
  confidence: number
  recommendedCardKey: string
  alternatives: string[]
}

const AUTH_CONFIG_KEY = "authConfig"
const SESSION_KEY = "supabaseSession"
const SYNC_STATE_KEY = "cardSyncState"
const EVENT_SIG_KEY = "lastRecommendationSignature"
const CARD_PROFILE_VERSION_KEY = "cardProfileVersion"
const EVENT_SIG_WINDOW_MS = 2 * 60 * 1000
const TOKEN_EXPIRY_SKEW_SECONDS = 60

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

export async function markSyncState(syncState: SyncState) {
  await chrome.storage.local.set({ [SYNC_STATE_KEY]: syncState })
}

export async function getSyncState(): Promise<SyncState | null> {
  const value = await chrome.storage.local.get(SYNC_STATE_KEY)
  const syncState = value[SYNC_STATE_KEY] as SyncState | undefined
  return syncState ?? null
}

export async function getCachedProfileVersion(): Promise<number> {
  const value = await chrome.storage.local.get(CARD_PROFILE_VERSION_KEY)
  const version = value[CARD_PROFILE_VERSION_KEY]
  return typeof version === "number" ? version : 0
}

function sessionExpiredOrNearExpiry(session: StoredSession): boolean {
  if (!session.expiresAt) return false
  const nowSeconds = Math.floor(Date.now() / 1000)
  return session.expiresAt <= nowSeconds + TOKEN_EXPIRY_SKEW_SECONDS
}

async function refreshStoredSession(forceRefresh = false): Promise<StoredSession> {
  const [config, session] = await Promise.all([getAuthConfig(), getStoredSession()])
  if (!config || !session) {
    throw new Error("Missing auth configuration or session")
  }

  if (!forceRefresh && !sessionExpiredOrNearExpiry(session)) {
    return session
  }

  const client = createClient(config.supabaseUrl, config.supabaseAnonKey)
  const { data, error } = await client.auth.refreshSession({ refresh_token: session.refreshToken })

  if (error || !data.session || !data.user) {
    await clearSession()
    throw new Error(error?.message ?? "Session refresh failed")
  }

  const refreshed: StoredSession = {
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
    expiresAt: data.session.expires_at,
    userId: data.user.id,
    email: data.user.email
  }

  await setStoredSession(refreshed)
  return refreshed
}

async function getClientWithSession(forceRefresh = false) {
  const [config, session] = await Promise.all([getAuthConfig(), refreshStoredSession(forceRefresh)])
  if (!config) throw new Error("Missing auth configuration")

  const client = createClient(config.supabaseUrl, config.supabaseAnonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${session.accessToken}`
      }
    }
  })

  return { client, config, session }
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

export async function fetchAndStoreUserCards(options?: { forceSessionRefresh?: boolean }) {
  const { client, session } = await getClientWithSession(Boolean(options?.forceSessionRefresh))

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

  const { data: profileRow } = await client
    .from("profiles")
    .select("profile_version")
    .eq("id", session.userId)
    .maybeSingle()

  if (typeof profileRow?.profile_version === "number") {
    await chrome.storage.local.set({ [CARD_PROFILE_VERSION_KEY]: profileRow.profile_version })
  }

  return mapped
}

export async function isCardCacheStale(): Promise<boolean> {
  const { client, session } = await getClientWithSession()
  const localVersion = await getCachedProfileVersion()
  const { data: profileRow, error } = await client
    .from("profiles")
    .select("profile_version")
    .eq("id", session.userId)
    .maybeSingle()

  if (error) {
    throw new Error(error.message)
  }

  const remoteVersion = typeof profileRow?.profile_version === "number" ? profileRow.profile_version : 0
  return remoteVersion > localVersion
}

function computeEventSignature(payload: RecommendationEventPayload): string {
  const normalizedDomain = payload.merchantDomain.trim().toLowerCase()
  return `${normalizedDomain}|${payload.detectedCategory}|${payload.recommendedCardKey}`
}

export async function getLastEventSignature(): Promise<string | null> {
  const value = await chrome.storage.local.get(EVENT_SIG_KEY)
  const state = value[EVENT_SIG_KEY] as { signature: string; seenAt: number } | undefined
  return state?.signature ?? null
}

export async function isDuplicateRecommendationEvent(payload: RecommendationEventPayload): Promise<boolean> {
  const signature = computeEventSignature(payload)
  const value = await chrome.storage.local.get(EVENT_SIG_KEY)
  const state = value[EVENT_SIG_KEY] as { signature: string; seenAt: number } | undefined
  const now = Date.now()

  if (state?.signature === signature && now - state.seenAt < EVENT_SIG_WINDOW_MS) {
    return true
  }

  await chrome.storage.local.set({
    [EVENT_SIG_KEY]: {
      signature,
      seenAt: now
    }
  })
  return false
}

export async function logRecommendationEvent(payload: RecommendationEventPayload) {
  const [config, session] = await Promise.all([getAuthConfig(), refreshStoredSession()])
  if (!config || !session) {
    throw new Error("Missing auth configuration or session")
  }

  const response = await fetch(`${config.supabaseUrl}/rest/v1/recommendation_events`, {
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

  if (!response.ok) {
    throw new Error(`Event log failed with status ${response.status}`)
  }
}
