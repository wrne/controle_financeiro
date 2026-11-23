// Acompanhamento do mês (totalizador): orçado × realizado × saldo por categoria e grupo, num mês de caixa.
// Funções puras. Valores em centavos. Saldo = orçado − realizado (despesa: quanto ainda posso gastar;
// receita: quanto ainda falta entrar). Negativo = passou do orçado (despesa) ou entrou mais que o previsto (receita).

import { byOrder } from '../budget/budget-grid.js'

function sumBy(rows) {
	const map = new Map()
	for (const r of rows) map.set(r.categoryId, (map.get(r.categoryId) ?? 0) + r.amountCents)
	return map
}

function totals(list) {
	const budgetCents = list.reduce((acc, x) => acc + x.budgetCents, 0)
	const actualCents = list.reduce((acc, x) => acc + x.actualCents, 0)
	return { budgetCents, actualCents, remainingCents: budgetCents - actualCents }
}

/**
 * @param {{ year: number, month: number, closed: boolean,
 *   groups: object[], categories: object[],
 *   budgetItems: { categoryId: string, amountCents: number }[],   orçado do mês
 *   actuals: { categoryId: string, amountCents: number }[],       realizado do mês (sem ignoradas)
 *   pending: { count: number, amountCents: number } }} input       sem categoria no mês (sem ignoradas)
 */
export function buildMonthSummary({ year, month, closed, groups, categories, budgetItems, actuals, pending }) {
	const budget = sumBy(budgetItems)
	const actual = sumBy(actuals)

	const outGroups = []
	for (const group of [...groups].sort(byOrder)) {
		const cats = categories
			.filter((c) => c.groupId === group.id)
			.sort(byOrder)
			.map((c) => {
				const budgetCents = budget.get(c.id) ?? 0
				const actualCents = actual.get(c.id) ?? 0
				return {
					id: c.id,
					name: c.name,
					archived: Boolean(c.archivedAt || group.archivedAt),
					budgetCents,
					actualCents,
					remainingCents: budgetCents - actualCents
				}
			})
			// Arquivada só aparece se tiver orçado ou realizado no mês (para os totais baterem).
			.filter((c) => !c.archived || budget.has(c.id) || actual.has(c.id))
		if (!cats.length) continue

		outGroups.push({
			id: group.id,
			name: group.name,
			kind: group.kind,
			resultClass: group.resultClass ?? null,
			archived: Boolean(group.archivedAt),
			categories: cats,
			...totals(cats)
		})
	}

	const revenue = totals(outGroups.filter((g) => g.kind === 'RECEITA'))
	const expense = totals(outGroups.filter((g) => g.kind === 'DESPESA'))

	return {
		year,
		month,
		closed,
		groups: outGroups,
		totals: {
			revenue,
			expense,
			balance: {
				budgetCents: revenue.budgetCents - expense.budgetCents,
				actualCents: revenue.actualCents - expense.actualCents
			}
		},
		pending: { count: pending?.count ?? 0, amountCents: pending?.amountCents ?? 0 }
	}
}
