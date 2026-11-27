// Lançamentos recorrentes (funções puras). Só mensais, só em conta corrente.
// Cada recorrente tem um histórico de valores ("a partir de tal mês, o valor é X"): o valor de um mês é o da versão
// mais recente que já vale nele. Reajustar a partir de um mês não muda os meses anteriores.
// Em cada mês, a ocorrência está lançada (há lançamento ligado), pulada ou a lançar (prevista, fora do realizado).

import { clampedDate } from '../periods/period-dates.js'

export const OCCURRENCE_STATUS = { PENDING: 'PENDING', LAUNCHED: 'LAUNCHED', SKIPPED: 'SKIPPED' }

/** Número do mês para comparar (ano * 12 + mês). */
export function monthIndex(year, month) {
	return year * 12 + (month - 1)
}

/** O recorrente vale no mês? (início ≤ mês ≤ fim; sem fim = sem prazo) */
export function isActiveIn(recurring, year, month) {
	const m = monthIndex(year, month)
	if (m < monthIndex(recurring.startYear, recurring.startMonth)) return false
	if (recurring.endYear != null && m > monthIndex(recurring.endYear, recurring.endMonth)) return false
	return true
}

/** Data da ocorrência: o dia do recorrente no mês (em mês curto, o último dia). */
export function occurrenceDate(dayOfMonth, year, month) {
	return clampedDate(year, month, dayOfMonth)
}

/** A data (YYYY-MM-DD) está no mês? */
export function isDateInMonth(iso, year, month) {
	return Number(iso.slice(0, 4)) === year && Number(iso.slice(5, 7)) === month
}

/**
 * Valor do mês: versão mais recente com início ≤ mês. Se nenhuma vale ainda (início do recorrente movido para antes
 * do primeiro valor), usa a mais antiga.
 * @param {{ fromYear: number, fromMonth: number, amountCents: number }[]} versions
 * @returns {number|null}
 */
export function amountFor(versions, year, month) {
	if (!versions.length) return null
	const sorted = [...versions].sort((a, b) => monthIndex(a.fromYear, a.fromMonth) - monthIndex(b.fromYear, b.fromMonth))
	const m = monthIndex(year, month)
	let chosen = sorted[0]
	for (const v of sorted) {
		if (monthIndex(v.fromYear, v.fromMonth) <= m) chosen = v
	}
	return chosen.amountCents
}

/**
 * Reajuste a partir de um mês: o novo valor vale desse mês em diante e as versões posteriores deixam de valer
 * ("os meses seguintes seguem este valor"). Os meses anteriores não mudam. Devolve as versões que ficam.
 */
export function applyAmountChange(versions, fromYear, fromMonth, amountCents) {
	const m = monthIndex(fromYear, fromMonth)
	return [
		...versions.filter((v) => monthIndex(v.fromYear, v.fromMonth) < m),
		{ fromYear, fromMonth, amountCents }
	].sort((a, b) => monthIndex(a.fromYear, a.fromMonth) - monthIndex(b.fromYear, b.fromMonth))
}

/**
 * Ocorrências do mês, uma por recorrente ativo.
 * @param {{ recurrings: object[],
 *   versions: { recurringId: string, fromYear: number, fromMonth: number, amountCents: number }[],
 *   skips: { recurringId: string }[],                       pulos do mês
 *   launched: { recurringId: string, id: string, date: string, amountCents: number }[],   lançamentos do mês
 *   year: number, month: number }} input
 */
export function buildOccurrences({ recurrings, versions, skips, launched, year, month }) {
	const skipped = new Set(skips.map((s) => s.recurringId))
	const launchedBy = new Map(launched.map((t) => [t.recurringId, t]))
	const versionsBy = new Map()
	for (const v of versions) {
		if (!versionsBy.has(v.recurringId)) versionsBy.set(v.recurringId, [])
		versionsBy.get(v.recurringId).push(v)
	}

	return recurrings
		// Um lançado aparece mesmo se o recorrente depois foi encerrado antes deste mês.
		.filter((r) => isActiveIn(r, year, month) || launchedBy.has(r.id))
		.map((r) => {
			const tx = launchedBy.get(r.id)
			const status = tx ? OCCURRENCE_STATUS.LAUNCHED : skipped.has(r.id) ? OCCURRENCE_STATUS.SKIPPED : OCCURRENCE_STATUS.PENDING
			return {
				recurringId: r.id,
				description: r.description,
				accountId: r.accountId,
				categoryId: r.categoryId,
				year,
				month,
				date: tx ? tx.date : occurrenceDate(r.dayOfMonth, year, month),
				amountCents: amountFor(versionsBy.get(r.id) ?? [], year, month),
				status,
				transactionId: tx?.id ?? null,
				launchedAmountCents: tx?.amountCents ?? null
			}
		})
		.sort((a, b) => a.date.localeCompare(b.date) || a.description.localeCompare(b.description))
}

/** Total das ocorrências a lançar, separado pelo tipo do grupo da categoria (kindOf: categoryId → RECEITA|DESPESA). */
export function pendingTotals(occurrences, kindOf) {
	const out = { count: 0, expenseCents: 0, revenueCents: 0 }
	for (const o of occurrences) {
		if (o.status !== OCCURRENCE_STATUS.PENDING) continue
		out.count += 1
		if (kindOf(o.categoryId) === 'RECEITA') out.revenueCents += o.amountCents
		else out.expenseCents += o.amountCents
	}
	return out
}
