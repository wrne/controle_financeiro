// Mês/ano escolhido, mantido ao trocar de tela. Fica num cookie simples (não é dado sensível), gravado pelo
// navegador quando uma tela mostra o seletor de mês ou ano, e lido pelo servidor quando a URL não traz ?ano=&mes=.
// Prioridade: URL > cookie > mês atual.

import { parseYear, parseMonth } from './dates.js'

export const PERIOD_COOKIE = 'fin_periodo'
export const PERIOD_COOKIE_MAX_AGE = 60 * 60 * 24 * 30

/** "2026-11" → { year: 2026, month: 11 }, ou null se ausente/inválido. */
export function parsePeriodCookie(value) {
	const m = typeof value === 'string' ? value.match(/^(\d{4})-(\d{2})$/) : null
	if (!m) return null
	const year = parseYear(m[1], null)
	const month = parseMonth(String(Number(m[2])))
	return year && month ? { year, month } : null
}

export function formatPeriodCookie(year, month) {
	return `${year}-${String(month).padStart(2, '0')}`
}

/**
 * @param {{ ano?: string, mes?: string }} params parâmetros da URL
 * @param {string|undefined} cookieValue valor do cookie fin_periodo
 * @param {{ year: number, month: number }} now mês atual (São Paulo)
 * @returns {{ year: number, month: number, monthInUrl: boolean }}
 */
export function resolvePeriod(params, cookieValue, now) {
	const saved = parsePeriodCookie(cookieValue)
	const year = parseYear(params?.ano, saved?.year ?? now.year)
	const urlMonth = parseMonth(params?.mes)
	const month = urlMonth ?? saved?.month ?? (year === now.year ? now.month : 1)
	return { year, month, monthInUrl: urlMonth !== null }
}
