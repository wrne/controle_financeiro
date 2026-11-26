import { AppError } from '../../../utils/app-error.js'
import { getClosedMonthsRepo, getPendingByMonthRepo, getAutoByMonthRepo } from '../../summary/repositories/actuals-repository.js'
import { closeMonthRepo, reopenMonthRepo } from '../repositories/months-repository.js'

/** Meses do ano com a situação: fechado e pendentes. */
export async function getMonths(year) {
	const [closed, pending, auto] = await Promise.all([getClosedMonthsRepo(year), getPendingByMonthRepo(year), getAutoByMonthRepo(year)])
	const closedSet = new Set(closed)
	const pendingByMonth = new Map(pending.map((p) => [p.month, p]))
	const autoByMonth = new Map(auto.map((a) => [a.month, a.count]))
	return {
		year,
		months: Array.from({ length: 12 }, (_, i) => ({
			month: i + 1,
			closed: closedSet.has(i + 1),
			pendingCount: pendingByMonth.get(i + 1)?.count ?? 0,
			// Classificados automaticamente e ainda não confirmados (revisão).
			autoCount: autoByMonth.get(i + 1) ?? 0
		}))
	}
}

/** Fecha ou reabre o mês. Só fecha sem pendentes: o realizado precisa estar todo classificado. */
export async function setMonth({ year, month }, { closed }) {
	if (closed) {
		const [pending] = await getPendingByMonthRepo(year, month)
		if (pending?.count) throw new AppError(409, `month has ${pending.count} uncategorized transaction(s)`)
		await closeMonthRepo(year, month)
	} else {
		await reopenMonthRepo(year, month)
	}
	return { year, month, closed }
}
