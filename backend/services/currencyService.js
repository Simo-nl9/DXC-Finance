const axios = require('axios')

/**
 * Currency conversion service
 * 
 * Fetches live exchange rates from the Frankfurter API (free, no key required)
 * and converts invoice amounts to USD for unified reporting.
 * 
 * Features:
 *  - In-memory cache with configurable TTL (default 1 hour)
 *  - Fallback to hardcoded rates when offline
 *  - Supports all major currencies used in the app (MAD, EUR, GBP, USD, …)
 */

const RATES_API_URL = 'https://api.frankfurter.dev/v1/latest?base=USD'
const CACHE_TTL_MS = parseInt(process.env.EXCHANGE_RATE_CACHE_TTL_MS) || 3600000 // 1 hour

const normalizeCurrencyCode = (value) => {
  if (!value) return null

  const raw = String(value).toUpperCase().trim()

  // Common aliases seen in invoices / OCR output
  if (raw === 'DH' || raw === 'DHS' || raw === 'DIRHAM' || raw === 'DIRHAMS') return 'MAD'

  // Handle long-form names (e.g. "Moroccan Dirham")
  const compact = raw.replace(/[^A-Z]/g, '')
  if (compact === 'MOROCCANDIRHAM' || compact === 'MOROCCANDIRHAMS') return 'MAD'

  return raw
}

// Hardcoded fallback rates (approximate, last updated Feb 2026)
// These are ONLY used when the live API is unreachable.
const FALLBACK_RATES = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  MAD: 10.0,
  CAD: 1.36,
  CHF: 0.88,
  JPY: 149.5,
  CNY: 7.24,
  AED: 3.67,
  SAR: 3.75,
  TRY: 30.5,
  INR: 83.1,
  BRL: 4.97,
  AUD: 1.54,
  ZAR: 18.9,
  TND: 3.12,
  DZD: 134.5,
  EGP: 30.9,
}

// In-memory cache
let rateCache = {
  rates: null,       // { USD: 1, EUR: 0.92, … }  — rates per 1 USD
  fetchedAt: 0,      // timestamp ms
  source: 'none',    // 'live' | 'fallback'
}

/**
 * Fetch latest exchange rates from the API.
 * Returns an object keyed by currency code with the amount of that currency per 1 USD.
 */
const fetchLiveRates = async () => {
  try {
    const response = await axios.get(RATES_API_URL, { timeout: 10000 })
    const data = response.data

    // Frankfurter returns { base: "USD", date: "…", rates: { EUR: 0.92, … } }
    const rates = { USD: 1, ...data.rates }
    return rates
  } catch (error) {
    console.error('[CurrencyService] Failed to fetch live rates:', error.message)
    return null
  }
}

/**
 * Get the current exchange-rate table (cached).
 * Transparently refreshes when the cache expires.
 */
const getRates = async () => {
  const now = Date.now()

  // Return cache if still fresh
  if (rateCache.rates && (now - rateCache.fetchedAt) < CACHE_TTL_MS) {
    return { rates: rateCache.rates, source: rateCache.source }
  }

  // Try live fetch
  const liveRates = await fetchLiveRates()

  if (liveRates) {
    rateCache = { rates: liveRates, fetchedAt: now, source: 'live' }
    console.log(`[CurrencyService] Rates refreshed from live API (${Object.keys(liveRates).length} currencies)`)
    return { rates: liveRates, source: 'live' }
  }

  // Fall back – use previous cache if it exists, otherwise hardcoded
  if (rateCache.rates) {
    console.warn('[CurrencyService] Using stale cached rates')
    return { rates: rateCache.rates, source: rateCache.source }
  }

  console.warn('[CurrencyService] Using hardcoded fallback rates')
  rateCache = { rates: FALLBACK_RATES, fetchedAt: now, source: 'fallback' }
  return { rates: FALLBACK_RATES, source: 'fallback' }
}

/**
 * Convert an amount from `fromCurrency` to USD.
 * 
 * @param {number} amount        - The original amount
 * @param {string} fromCurrency  - ISO 4217 currency code (e.g. "EUR", "MAD")
 * @returns {{ amountUSD: number, exchangeRate: number, rateSource: string }}
 */
const convertToUSD = async (amount, fromCurrency) => {
  if (amount == null || !fromCurrency) {
    return { amountUSD: null, exchangeRate: null, rateSource: 'none' }
  }

  const upperCurrency = normalizeCurrencyCode(fromCurrency)
  if (!upperCurrency) {
    return { amountUSD: null, exchangeRate: null, rateSource: 'none' }
  }

  // Short-circuit: already USD
  if (upperCurrency === 'USD') {
    return { amountUSD: amount, exchangeRate: 1, rateSource: 'identity' }
  }

  const { rates, source } = await getRates()

  // Frankfurter provides a limited currency set; fall back to our hardcoded
  // rates for currencies it doesn't include (e.g. MAD).
  let rate = rates?.[upperCurrency]
  let effectiveSource = source

  if (rate == null && FALLBACK_RATES[upperCurrency] != null) {
    rate = FALLBACK_RATES[upperCurrency]
    effectiveSource = 'fallback'
    console.warn(`[CurrencyService] Live rates missing "${upperCurrency}" — using fallback rate`)
  }

  if (rate == null) {
    console.warn(`[CurrencyService] Unknown currency "${upperCurrency}" — cannot convert`)
    return { amountUSD: null, exchangeRate: null, rateSource: 'unknown_currency' }
  }

  // rates are "X per 1 USD", so USD = amount / rate
  const amountUSD = parseFloat((amount / rate).toFixed(2))
  const exchangeRate = parseFloat((1 / rate).toFixed(6))

  return { amountUSD, exchangeRate, rateSource: effectiveSource }
}

/**
 * Force-refresh rates (useful for an admin endpoint)
 */
const refreshRates = async () => {
  rateCache.fetchedAt = 0 // invalidate cache
  return getRates()
}

module.exports = {
  getRates,
  convertToUSD,
  refreshRates,
  FALLBACK_RATES,
}
