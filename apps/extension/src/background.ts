import {
  fetchAndStoreUserCards,
  getLastEventSignature,
  getSyncState,
  isDuplicateRecommendationEvent,
  logRecommendationEvent,
  markSyncState,
  type RecommendationEventPayload,
  type SyncState
} from "./supabase"

const SYNC_ALARM = "cardpilot-sync"
const LOG_RETRY_ALARM = "cardpilot-log-retry"
const SYNC_INTERVAL_MINUTES = 60 * 6
const LOG_MAX_ATTEMPTS = 5
const LOG_BASE_BACKOFF_MS = 1500

type QueuedLogEvent = {
  id: string
  attempts: number
  nextAttemptAt: number
  payload: RecommendationEventPayload
}

const LOG_QUEUE_KEY = "recommendationEventQueue"

function makeEventId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function computeBackoffMs(attempt: number) {
  return Math.min(LOG_BASE_BACKOFF_MS * 2 ** (attempt - 1), 60_000)
}

async function scheduleSyncAlarm() {
  await chrome.alarms.create(SYNC_ALARM, {
    delayInMinutes: 1,
    periodInMinutes: SYNC_INTERVAL_MINUTES
  })
}

async function scheduleLogRetryAlarm(delayMs: number) {
  await chrome.alarms.create(LOG_RETRY_ALARM, {
    when: Date.now() + Math.max(delayMs, 1000)
  })
}

async function enqueueLogEvent(payload: RecommendationEventPayload) {
  const state = await chrome.storage.local.get(LOG_QUEUE_KEY)
  const queue = Array.isArray(state[LOG_QUEUE_KEY]) ? (state[LOG_QUEUE_KEY] as QueuedLogEvent[]) : []

  queue.push({
    id: makeEventId(),
    attempts: 0,
    nextAttemptAt: Date.now(),
    payload
  })

  await chrome.storage.local.set({ [LOG_QUEUE_KEY]: queue })
}

async function syncCards(reason: SyncState["reason"]) {
  try {
    const cards = await fetchAndStoreUserCards()
    await markSyncState({
      status: "ok",
      reason,
      syncedAt: Date.now(),
      syncedCardCount: cards.length
    })
  } catch (error) {
    await markSyncState({
      status: "error",
      reason,
      syncedAt: Date.now(),
      error: error instanceof Error ? error.message : String(error)
    })
  }
}

async function flushLogQueue() {
  const state = await chrome.storage.local.get(LOG_QUEUE_KEY)
  const queue = Array.isArray(state[LOG_QUEUE_KEY]) ? (state[LOG_QUEUE_KEY] as QueuedLogEvent[]) : []
  if (queue.length === 0) return

  const now = Date.now()
  const nextQueue: QueuedLogEvent[] = []
  let nextRetryAt: number | null = null

  for (const event of queue) {
    if (event.nextAttemptAt > now) {
      nextQueue.push(event)
      nextRetryAt = nextRetryAt === null ? event.nextAttemptAt : Math.min(nextRetryAt, event.nextAttemptAt)
      continue
    }

    try {
      await logRecommendationEvent(event.payload)
    } catch {
      const attempts = event.attempts + 1
      if (attempts >= LOG_MAX_ATTEMPTS) {
        continue
      }

      const nextAttemptAt = now + computeBackoffMs(attempts)
      nextQueue.push({ ...event, attempts, nextAttemptAt })
      nextRetryAt = nextRetryAt === null ? nextAttemptAt : Math.min(nextRetryAt, nextAttemptAt)
    }
  }

  await chrome.storage.local.set({ [LOG_QUEUE_KEY]: nextQueue })

  if (nextRetryAt !== null) {
    await scheduleLogRetryAlarm(nextRetryAt - Date.now())
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  await scheduleSyncAlarm()
  await syncCards("install")
})

chrome.runtime.onStartup.addListener(async () => {
  await scheduleSyncAlarm()
  await syncCards("startup")
})

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === SYNC_ALARM) {
    await syncCards("interval")
    return
  }

  if (alarm.name === LOG_RETRY_ALARM) {
    await flushLogQueue()
  }
})

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "log_recommendation_event") {
    void (async () => {
      const payload = message.payload as RecommendationEventPayload
      const duplicate = await isDuplicateRecommendationEvent(payload)
      if (duplicate) {
        sendResponse({ ok: true, deduped: true, signature: await getLastEventSignature() })
        return
      }

      await enqueueLogEvent(payload)
      await flushLogQueue()
      sendResponse({ ok: true })
    })().catch((error) => {
      sendResponse({ ok: false, error: String(error) })
    })

    return true
  }

  if (message?.type === "sync_cards") {
    void syncCards("manual").then(async () => {
      const syncState = await getSyncState()
      sendResponse({ ok: true, syncState })
    }).catch((error) => sendResponse({ ok: false, error: String(error) }))

    return true
  }
})
