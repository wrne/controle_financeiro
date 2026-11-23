import { getYearDataRepo } from '../../budget/repositories/budget-repository.js'
import { getYearActualsRepo, getClosedMonthsRepo } from '../../summary/repositories/actuals-repository.js'
import { computeYearResults } from '../results-calc.js'

/** Resultado do ano: mês fechado usa o realizado; mês aberto usa o orçado (os dois vêm em cada mês). */
export async function getResults(year) {
	const [data, actualItems, closedMonths] = await Promise.all([
		getYearDataRepo(year), getYearActualsRepo(year), getClosedMonthsRepo(year)
	])
	return {
		year,
		closedMonths,
		...computeYearResults({ groups: data.groups, categories: data.categories, budgetItems: data.items, actualItems, closedMonths })
	}
}
