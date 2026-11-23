import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildMonthSummary } from './summary-calc.js'

const groups = [
	{ id: 'rec', name: 'Receitas', kind: 'RECEITA', resultClass: null, sortOrder: 1 },
	{ id: 'dia', name: 'Dia a dia', kind: 'DESPESA', resultClass: 'BASICO', sortOrder: 2 },
	{ id: 'velho', name: 'Velho', kind: 'DESPESA', resultClass: 'BASICO', sortOrder: 3, archivedAt: new Date() }
]
const categories = [
	{ id: 'pag', groupId: 'rec', name: 'Pagamentos', sortOrder: 1 },
	{ id: 'mer', groupId: 'dia', name: 'Mercado', sortOrder: 1 },
	{ id: 'res', groupId: 'dia', name: 'Restaurante', sortOrder: 2 },
	{ id: 'arq', groupId: 'dia', name: 'Arquivada', sortOrder: 3, archivedAt: new Date() },
	{ id: 'arq2', groupId: 'dia', name: 'Arquivada com gasto', sortOrder: 4, archivedAt: new Date() },
	{ id: 'v1', groupId: 'velho', name: 'Do grupo arquivado', sortOrder: 1 }
]

test('totalizador: orçado, realizado e saldo por categoria, grupo e tipo', () => {
	const s = buildMonthSummary({
		year: 2026, month: 11, closed: false, groups, categories,
		budgetItems: [
			{ categoryId: 'pag', amountCents: 1000000 },
			{ categoryId: 'mer', amountCents: 80000 },
			{ categoryId: 'res', amountCents: 30000 }
		],
		actuals: [
			{ categoryId: 'pag', amountCents: 1000000 },
			{ categoryId: 'mer', amountCents: 50000 },
			{ categoryId: 'mer', amountCents: -2000 }, // estorno abate
			{ categoryId: 'res', amountCents: 35000 },
			{ categoryId: 'arq2', amountCents: 1500 }
		],
		pending: { count: 3, amountCents: 12345 }
	})

	assert.deepEqual(s.groups.map((g) => g.id), ['rec', 'dia'])
	const dia = s.groups[1]
	assert.deepEqual(dia.categories.map((c) => [c.id, c.budgetCents, c.actualCents, c.remainingCents, c.archived]), [
		['mer', 80000, 48000, 32000, false],
		['res', 30000, 35000, -5000, false],
		['arq2', 0, 1500, -1500, true]
	])
	assert.deepEqual([dia.budgetCents, dia.actualCents, dia.remainingCents], [110000, 84500, 25500])
	assert.deepEqual(s.totals.revenue, { budgetCents: 1000000, actualCents: 1000000, remainingCents: 0 })
	assert.deepEqual(s.totals.expense, { budgetCents: 110000, actualCents: 84500, remainingCents: 25500 })
	assert.deepEqual(s.totals.balance, { budgetCents: 890000, actualCents: 915500 })
	assert.deepEqual(s.pending, { count: 3, amountCents: 12345 })
	assert.equal(s.closed, false)
})

test('totalizador: categoria de grupo arquivado aparece só com valor no mês', () => {
	const base = { year: 2026, month: 1, closed: true, groups, categories, budgetItems: [], pending: null }
	assert.equal(buildMonthSummary({ ...base, actuals: [] }).groups.length, 2)
	const s = buildMonthSummary({ ...base, actuals: [{ categoryId: 'v1', amountCents: 700 }] })
	assert.deepEqual(s.groups.map((g) => g.id), ['rec', 'dia', 'velho'])
	assert.equal(s.groups[2].categories[0].archived, true)
	assert.deepEqual(s.pending, { count: 0, amountCents: 0 })
})
