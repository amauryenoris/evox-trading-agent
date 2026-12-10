import { getNextTradingDay } from './alpaca'

export async function computeCooldownDates() {
  let cooldownDates: { endOfTradingDay: Date; nextTradingDay1: Date; nextTradingDay3: Date } | null = null
  try {
    const nowUTC = new Date()
    const marketCloseUTC = new Date(nowUTC)
    marketCloseUTC.setUTCHours(21, 0, 0, 0)
    const [nextTradingDay1, nextTradingDay3] = await Promise.all([
      getNextTradingDay(nowUTC, 1),
      getNextTradingDay(nowUTC, 3),
    ])
    const endOfTradingDay = nowUTC < marketCloseUTC ? marketCloseUTC : nextTradingDay1
    cooldownDates = { endOfTradingDay, nextTradingDay1, nextTradingDay3 }
  } catch (err) {
    console.error('[COOLDOWN_DATES_ERROR]', err)
  }
  return cooldownDates
}
