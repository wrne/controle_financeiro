// Regras de tela dos recorrentes (funções puras, testadas). O cálculo oficial (ocorrências, valor do mês) é da API.

import { MONTH_SHORT } from './dates.js'

export function daysInMonth(year, month) {
	return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** "mar/2026" */
export function monthLabel(year, month) {
	return `${MONTH_SHORT[month - 1].toLowerCase()}/${year}`
}

/** "YYYY-MM" do <input type="month"> → { year, month } (vazio → null). */
export function parseMonthInput(value) {
	const m = /^(\d{4})-(\d{2})$/.exec(value ?? '')
	if (!m) return null
	const month = Number(m[2])
	return month >= 1 && month <= 12 ? { year: Number(m[1]), month } : null
}

export function toMonthInput(year, month) {
	return year ? `${year}-${String(month).padStart(2, '0')}` : ''
}
