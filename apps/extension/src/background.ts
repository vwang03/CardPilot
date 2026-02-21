import { logRecommendationEvent } from "./supabase"

chrome.runtime.onInstalled.addListener(() => {
  console.log("CardPilot extension installed")
})

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "log_recommendation_event") return

  void logRecommendationEvent(message.payload)
    .then(() => sendResponse({ ok: true }))
    .catch((error) => sendResponse({ ok: false, error: String(error) }))

  return true
})
