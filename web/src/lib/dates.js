// Datas no fuso America/Sao_Paulo (o mês "atual" não pode depender do fuso do servidor).

export const TIME_ZONE = 'America/Sao_Paulo'

export const MONTH_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
export const MONTH_LONG = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/**
 * Ano e mês atuais em São Paulo.
 * @param {Date} [now]
 * @returns {{ year: number, month: number }} month de 1 a 12
 */
export function currentYearMonth(now = new Date()) {
	const parts = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, year: 'numeric', month: 'numeric' }).formatToParts(now)
	return {
		year: Number(parts.find((p) => p.type === 'year').value),
		month: Number(parts.find((p) => p.type === 'month').value)
	}
}

/** Ano vindo da URL (?ano=2026), ou o padrão se ausente/inválido. */
export function parseYear(value, fallback) {
	const year = Number(value)
	return Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : fallback
}

/** Mês vindo da URL (?mes=3), ou null se ausente/inválido. */
export function parseMonth(value) {
	const month = Number(value)
	return Number.isInteger(month) && month >= 1 && month <= 12 ? month : null
}

/**
 * Data de hoje em São Paulo, no formato YYYY-MM-DD.
 * @param {Date} [now]
 */
export function todayIso(now = new Date()) {
	return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

/** Mês vizinho: shiftMonth(2026, 12, 1) → { year: 2027, month: 1 }. */
export function shiftMonth(year, month, delta) {
	const index = year * 12 + (month - 1) + delta
	return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

/** "2026-11-05" → "05/11/2026" (sem passar por Date, para não depender de fuso). */
export function formatDateBR(iso) {
	if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return ''
	const [y, m, d] = iso.split('-')
	return `${d}/${m}/${y}`
}

/** Instante (ISO com fuso) → "27/11/2026 14:05" em São Paulo. */
export function formatDateTimeBR(value) {
	const d = new Date(value)
	if (Number.isNaN(d.getTime())) return ''
	const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
		timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
	}).formatToParts(d).map((p) => [p.type, p.value]))
	return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`
}
