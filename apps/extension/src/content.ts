import {
  classifyCategoryWithAi,
  generateExplanationWithAi,
  recommendCards,
  type CategoryPrediction,
  type CardCategory,
  type UserCard
} from "@cardpilot/shared"
import { getAuthConfig, getStoredSession } from "./supabase"

const WIDGET_ID = "cardpilot-widget"

const demoCards: UserCard[] = [
  { cardKey: "chase_sapphire_reserve" },
  { cardKey: "chase_freedom_unlimited" },
  { cardKey: "amex_gold" }
]

const CATEGORY_OPTIONS: Array<{ value: CardCategory; label: string }> = [
  { value: "travel", label: "Travel" },
  { value: "dining", label: "Dining" },
  { value: "grocery", label: "Grocery" },
  { value: "gas", label: "Gas" },
  { value: "online_retail", label: "Online retail" },
  { value: "other", label: "Other" }
]

async function loadUserCards(): Promise<UserCard[]> {
  const data = await chrome.storage.sync.get("userCards")
  const cards = data.userCards
  if (!Array.isArray(cards) || cards.length === 0) return demoCards

  return cards
    .filter((card): card is UserCard => Boolean(card?.cardKey))
    .map((card) => ({
      cardKey: card.cardKey,
      nickname: card.nickname,
      customMultipliers: card.customMultipliers
    }))
}

function hasCheckoutForm(): boolean {
  const fields = Array.from(document.querySelectorAll("input"))
  let hasCardNumber = false
  let hasExp = false
  let hasCvv = false

  for (const field of fields) {
    const key = `${field.name} ${field.id} ${field.getAttribute("autocomplete") ?? ""} ${field.getAttribute("placeholder") ?? ""}`.toLowerCase()
    if (/(card|cc|number)/.test(key)) hasCardNumber = true
    if (/(exp|mm\/yy|expiry|expiration|month|year)/.test(key)) hasExp = true
    if (/(cvv|cvc|security|verification)/.test(key)) hasCvv = true
  }

  const strictCardFormDetected = hasCardNumber && hasExp && hasCvv
  if (strictCardFormDetected) return true

  const checkoutPathSignal = /(checkout|payment|billing|pay|cart)/.test(window.location.pathname.toLowerCase())
  const checkoutBodySignal = /(checkout|payment method|billing address|place order|complete purchase|credit card|debit card)/.test(
    document.body.innerText.slice(0, 12000).toLowerCase()
  )
  const paymentIframeSignal = Array.from(document.querySelectorAll("iframe")).some((frame) => {
    const src = (frame.getAttribute("src") ?? "").toLowerCase()
    const title = (frame.getAttribute("title") ?? "").toLowerCase()
    const name = (frame.getAttribute("name") ?? "").toLowerCase()
    const combined = `${src} ${title} ${name}`
    return /(payment|card|checkout|stripe|adyen|braintree|paypal|klarna)/.test(combined)
  })

  return Boolean(paymentIframeSignal || (checkoutPathSignal && checkoutBodySignal))
}

function detectMerchantName(): string | undefined {
  const ogSite = document.querySelector('meta[property="og:site_name"]')?.getAttribute("content")?.trim()
  if (ogSite) return ogSite
  const title = document.title?.trim()
  if (!title) return undefined
  return title.split("|")[0]?.trim()
}

function detectAmount(): number | undefined {
  const bodyText = document.body.innerText
  const matches = bodyText.match(/\$\s?([0-9,]+(?:\.[0-9]{2})?)/g)
  if (!matches || matches.length === 0) return undefined
  const last = matches[matches.length - 1]
  const numeric = Number(last.replace(/[^0-9.]/g, ""))
  return Number.isFinite(numeric) && numeric > 0 ? numeric : undefined
}

function makeWidgetContainer(): HTMLElement {
  const container = document.createElement("aside")
  container.id = WIDGET_ID
  container.style.position = "fixed"
  container.style.right = "20px"
  container.style.bottom = "20px"
  container.style.width = "320px"
  container.style.background = "#fffdf8"
  container.style.border = "1px solid #e5dccf"
  container.style.borderRadius = "12px"
  container.style.padding = "14px"
  container.style.zIndex = "2147483647"
  container.style.boxShadow = "0 10px 24px rgba(0,0,0,0.12)"
  container.style.fontFamily = "Avenir Next, Segoe UI, sans-serif"
  return container
}

function renderCategoryChoices(container: HTMLElement, onConfirm: (category: CardCategory) => void) {
  const chooser = container.querySelector("#cardpilot-category-choices")
  if (!chooser) return

  for (const option of CATEGORY_OPTIONS) {
    const button = document.createElement("button")
    button.type = "button"
    button.textContent = option.label
    button.dataset.category = option.value
    button.style.border = "1px solid #d9d0c4"
    button.style.borderRadius = "999px"
    button.style.padding = "4px 8px"
    button.style.background = "#fff"
    button.style.cursor = "pointer"
    button.style.fontSize = "12px"
    button.addEventListener("click", () => onConfirm(option.value))
    chooser.appendChild(button)
  }
}

async function createWidget() {
  const existing = document.getElementById(WIDGET_ID)
  if (existing) existing.remove()

  const container = makeWidgetContainer()
  container.innerHTML = "<strong>CardPilot</strong><p style='margin-top:10px'>Analyzing checkout...</p>"
  document.body.appendChild(container)

  const domain = window.location.hostname
  const amount = detectAmount()
  const cards = await loadUserCards()
  const pageText = document.body.innerText.slice(0, 5000)
  const basePrediction = await resolveCategory(domain, pageText)

  const runRecommendation = async (prediction: CategoryPrediction, confirmedCategory?: CardCategory) => {
    const recommendation = recommendCards({
      category: prediction.category,
      confidence: prediction.confidence,
      amount,
      cards
    })

    const explanation = await generateExplanationWithAi({
      recommendation,
      category: prediction.category,
      confidence: prediction.confidence
    })

    const lowConfidence = prediction.confidence < 0.8
    const badge = lowConfidence
      ? `<span style="background:#fff1c8;color:#5f4d00;padding:2px 8px;border-radius:999px;font-size:12px;">Low confidence (${Math.round(prediction.confidence * 100)}%)</span>`
      : `<span style="background:#dff6e4;color:#0b5d31;padding:2px 8px;border-radius:999px;font-size:12px;">High confidence</span>`

    const alternativesMarkup = recommendation.alternatives
      .map((alt) => `<li>${alt.displayName}: $${alt.estimatedValueUsd.toFixed(2)}</li>`)
      .join("")

    const confirmedText = confirmedCategory
      ? `<div style="margin-top:8px;font-size:12px;color:#0b5d31;">Category confirmed: <strong>${confirmedCategory.replace("_", " ")}</strong></div>`
      : ""

    const showChoices = prediction.confidence < 0.6 && !confirmedCategory

    container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <strong style="font-size:16px;">CardPilot</strong>
        ${badge}
      </div>
      <p style="margin:10px 0 6px;font-size:14px;line-height:1.35;">${explanation}</p>
      <div style="font-size:13px;color:#6e6658;">Top card: <strong>${recommendation.top.displayName}</strong></div>
      <div style="font-size:13px;color:#6e6658;">Estimated value: <strong>$${recommendation.top.estimatedValueUsd.toFixed(2)}</strong></div>
      ${recommendation.alternatives.length > 0 ? `<div style="margin-top:8px;font-size:13px;"><strong>Also strong:</strong><ul style="margin:6px 0 0 18px;padding:0;">${alternativesMarkup}</ul></div>` : ""}
      ${showChoices ? `<div style="margin-top:10px;"><div style="font-size:12px;margin-bottom:6px;color:#6e6658;">Confirm purchase category</div><div id="cardpilot-category-choices" style="display:flex;flex-wrap:wrap;gap:6px;"></div></div>` : ""}
      ${confirmedText}
    `

    if (showChoices) {
      renderCategoryChoices(container, (category) => {
        void runRecommendation({ category, confidence: 1, source: "ai" }, category)
      })
    }

    chrome.runtime.sendMessage({
      type: "log_recommendation_event",
      payload: {
        merchantName: detectMerchantName(),
        merchantDomain: domain,
        detectedCategory: confirmedCategory ?? prediction.category,
        confidence: prediction.confidence,
        recommendedCardKey: recommendation.top.cardKey,
        alternatives: recommendation.alternatives.map((card) => card.cardKey)
      }
    })
  }

  await runRecommendation(basePrediction)
}

async function resolveCategory(domain: string, pageText: string): Promise<CategoryPrediction> {
  const [config, session] = await Promise.all([getAuthConfig(), getStoredSession()])
  if (config?.appUrl) {
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" }
      if (session?.accessToken) {
        headers.Authorization = `Bearer ${session.accessToken}`
      }

      const response = await fetch(`${config.appUrl.replace(/\/$/, "")}/api/category-resolve`, {
        method: "POST",
        headers,
        body: JSON.stringify({ domain, pageText })
      })
      if (response.ok) {
        const prediction = (await response.json()) as CategoryPrediction
        if (prediction.category && typeof prediction.confidence === "number") {
          return prediction
        }
      }
    } catch {
      // Fallback to local classifier.
    }
  }

  return classifyCategoryWithAi({ domain, pageText })
}

function init() {
  if (!hasCheckoutForm()) return
  void createWidget()
}

init()

const observer = new MutationObserver(() => {
  if (!document.getElementById(WIDGET_ID) && hasCheckoutForm()) {
    void createWidget()
  }
})

observer.observe(document.documentElement, { childList: true, subtree: true })
