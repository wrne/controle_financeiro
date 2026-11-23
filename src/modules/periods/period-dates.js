// Datas da fatura do cartão a partir dos dias fixos da conta (funções puras, datas em texto YYYY-MM-DD).
// O mês de caixa da fatura é o mês do vencimento: toda a fatura (parcelas inclusive) pesa nesse mês.
// Dia que não existe no mês (ex.: 31 em fevereiro) vira o último dia do mês.

function pad(n) {
	return String(n).padStart(2, '0')
}

export function daysInMonth(year, month) {
	return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** Data do dia `day` em ano/mês, limitada ao último dia do mês. */
export function clampedDate(year, month, day) {
	return `${year}-${pad(month)}-${pad(Math.min(day, daysInMonth(year, month)))}`
}

/** Mês anterior ({year, month}). */
export function previousMonth(year, month) {
	return month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 }
}

/** Soma dias a uma data YYYY-MM-DD. */
export function addDays(iso, days) {
	const d = new Date(`${iso}T00:00:00Z`)
	d.setUTCDate(d.getUTCDate() + days)
	return d.toISOString().slice(0, 10)
}

function closingDateFor({ closingDay, dueDay }, year, month) {
	// Fecha antes do vencimento no mesmo mês (ex.: fecha 9, vence 16). Se o dia de fechamento é maior que o
	// do vencimento (ex.: fecha 28, vence 5), o fechamento é no mês anterior ao do vencimento.
	if (closingDay < dueDay) return clampedDate(year, month, closingDay)
	const prev = previousMonth(year, month)
	return clampedDate(prev.year, prev.month, closingDay)
}

/**
 * Fatura do cartão que vence em ano/mês (o mês de caixa).
 * @param {{ closingDay: number, dueDay: number }} account
 * @param {number} year
 * @param {number} month 1 a 12
 * @returns {{ cashYear: number, cashMonth: number, startDate: string, closingDate: string, dueDate: string }}
 */
export function invoiceDates(account, year, month) {
	const { closingDay, dueDay } = account
	if (!Number.isInteger(closingDay) || !Number.isInteger(dueDay) || closingDay === dueDay
		|| closingDay < 1 || closingDay > 31 || dueDay < 1 || dueDay > 31) {
		throw new Error('invalid card days')
	}
	const prev = previousMonth(year, month)
	return {
		cashYear: year,
		cashMonth: month,
		startDate: addDays(closingDateFor(account, prev.year, prev.month), 1),
		closingDate: closingDateFor(account, year, month),
		dueDate: clampedDate(year, month, dueDay)
	}
}
