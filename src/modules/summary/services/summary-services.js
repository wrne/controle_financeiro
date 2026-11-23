import { getYearDataRepo } from '../../budget/repositories/budget-repository.js'
import { buildMonthSummary } from '../summary-calc.js'
import { getMonthActualsRepo, getPendingByMonthRepo, getClosedMonthsRepo } from '../repositories/actuals-repository.js'

/** Acompanhamento do mês de caixa: orçado × realizado × saldo por categoria, e os pendentes. */
export async function getMonthSummary({ year, month }) {
	const [data, actuals, [pending], closed] = await Promise.all([
		getYearDataRepo(year),
		getMonthActualsRepo(year, month),
		getPendingByMonthRepo(year, month),
		getClosedMonthsRepo(year)
	])
	return buildMonthSummary({
		year,
		month,
		closed: closed.includes(month),
		groups: data.groups,
		categories: data.categories,
		budgetItems: data.items.filter((i) => i.month === month),
		actuals,
		pending
	})
}
