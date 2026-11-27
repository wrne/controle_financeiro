import { getYearDataRepo } from '../../budget/repositories/budget-repository.js'
import { buildMonthSummary } from '../summary-calc.js'
import { pendingTotals } from '../../recurring/recurring-calc.js'
import { getOccurrences } from '../../recurring/services/recurring-services.js'
import { getMonthActualsRepo, getPendingByMonthRepo, getClosedMonthsRepo } from '../repositories/actuals-repository.js'

/**
 * Acompanhamento do mês de caixa: orçado × realizado × saldo por categoria, os pendentes e os recorrentes ainda
 * a lançar (previstos, fora do realizado).
 */
export async function getMonthSummary({ year, month }) {
	const [data, actuals, [pending], closed, occurrences] = await Promise.all([
		getYearDataRepo(year),
		getMonthActualsRepo(year, month),
		getPendingByMonthRepo(year, month),
		getClosedMonthsRepo(year),
		getOccurrences({ year, month })
	])
	const groupKind = new Map(data.groups.map((g) => [g.id, g.kind]))
	const categoryKind = new Map(data.categories.map((c) => [c.id, groupKind.get(c.groupId)]))
	const summary = buildMonthSummary({
		year,
		month,
		closed: closed.includes(month),
		groups: data.groups,
		categories: data.categories,
		budgetItems: data.items.filter((i) => i.month === month),
		actuals,
		pending
	})
	return { ...summary, recurring: pendingTotals(occurrences, (id) => categoryKind.get(id)) }
}
