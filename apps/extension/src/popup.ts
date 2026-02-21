import {
  clearSession,
  fetchAndStoreUserCards,
  getAuthConfig,
  getStoredSession,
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

document.getElementById("sign-in")?.addEventListener("click", async () => {
  setStatus("Signing in...")
  try {
    await storeConfigFromInputs()
    await signInWithEmail(emailEl.value.trim(), passwordEl.value)
    const cards = await fetchAndStoreUserCards()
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
    const cards = await fetchAndStoreUserCards()
    setStatus(`Signed in with Google. Synced ${cards.length} cards.`)
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Google sign-in failed")
  }
})

document.getElementById("sync-only")?.addEventListener("click", async () => {
  setStatus("Syncing cards...")
  try {
    await storeConfigFromInputs()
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
  const [config, session] = await Promise.all([getAuthConfig(), getStoredSession()])
  if (config) {
    urlEl.value = config.supabaseUrl
    anonEl.value = config.supabaseAnonKey
    appUrlEl.value = config.appUrl ?? ""
  }
  if (session) {
    setStatus(`Signed in as ${session.email ?? session.userId}`)
  }
}

void bootstrap()
