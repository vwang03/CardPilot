import {
  clearSession,
  fetchAndStoreUserCards,
  getAuthConfig,
  isCardCacheStale,
  getStoredSession,
  getSyncState,
  setAuthConfig,
  signInWithEmail,
  signInWithGoogle
} from "./supabase"

const statusEl = document.getElementById("status") as HTMLParagraphElement
const urlEl = document.getElementById("supabase-url") as HTMLInputElement
const anonEl = document.getElementById("supabase-anon") as HTMLInputElement
const appUrlEl = document.getElementById("app-url") as HTMLInputElement
const emailEl = document.getElementById("email") as HTMLInputElement
const passwordEl = document.getElementById("password") as HTMLInputElement

function setStatus(message: string) {
  statusEl.textContent = message
}

async function storeConfigFromInputs() {
  const supabaseUrl = urlEl.value.trim()
  const supabaseAnonKey = anonEl.value.trim()
  const appUrl = appUrlEl.value.trim()

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Supabase URL and anon key are required")
  }

  await setAuthConfig({ supabaseUrl, supabaseAnonKey, appUrl: appUrl || undefined })
}

async function triggerBackgroundSync() {
  try {
    const response = await chrome.runtime.sendMessage({ type: "sync_cards" })
    if (!response?.ok) {
      return null
    }
    return response.syncState as { syncedAt?: number; syncedCardCount?: number; status?: string } | null
  } catch {
    return null
  }
}

document.getElementById("sign-in")?.addEventListener("click", async () => {
  setStatus("Signing in...")
  try {
    await storeConfigFromInputs()
    await signInWithEmail(emailEl.value.trim(), passwordEl.value)
    const cards = await fetchAndStoreUserCards({ forceSessionRefresh: true })
    await triggerBackgroundSync()
    setStatus(`Signed in. Synced ${cards.length} cards.`)
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Sign-in failed")
  }
})

document.getElementById("google-sign-in")?.addEventListener("click", async () => {
  setStatus("Opening Google sign-in...")
  try {
    await storeConfigFromInputs()
    await signInWithGoogle()
    const cards = await fetchAndStoreUserCards({ forceSessionRefresh: true })
    await triggerBackgroundSync()
    setStatus(`Signed in with Google. Synced ${cards.length} cards.`)
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Google sign-in failed")
  }
})

document.getElementById("sync-only")?.addEventListener("click", async () => {
  setStatus("Syncing cards...")
  try {
    await storeConfigFromInputs()
    const syncState = await triggerBackgroundSync()
    if (syncState?.status === "ok") {
      setStatus(`Synced ${syncState.syncedCardCount ?? 0} cards.`)
      return
    }

    const cards = await fetchAndStoreUserCards()
    setStatus(`Synced ${cards.length} cards.`)
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Sync failed")
  }
})

document.getElementById("sign-out")?.addEventListener("click", async () => {
  await clearSession()
  setStatus("Signed out and cleared extension session.")
})

async function bootstrap() {
  const [config, session, syncState] = await Promise.all([getAuthConfig(), getStoredSession(), getSyncState()])
  if (config) {
    urlEl.value = config.supabaseUrl
    anonEl.value = config.supabaseAnonKey
    appUrlEl.value = config.appUrl ?? ""
  }
  if (session) {
    setStatus(`Signed in as ${session.email ?? session.userId}`)
  }
  if (syncState?.status === "ok") {
    const syncDate = new Date(syncState.syncedAt).toLocaleString()
    setStatus(`Last sync: ${syncDate} (${syncState.syncedCardCount ?? 0} cards)`)
  }

  if (session) {
    try {
      const stale = await isCardCacheStale()
      if (stale) {
        setStatus("Web card updates detected. Click Sync now to refresh extension cards.")
      }
    } catch {
      // Ignore stale checks if network/session is unavailable.
    }
  }
}

void bootstrap()
