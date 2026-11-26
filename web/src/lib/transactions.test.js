import { test } from 'node:test'
import assert from 'node:assert/strict'
import { toSignedCents, categoryOptions, categoryIndex, reimbursableCents, listTotals } from './transactions.js'
import { shiftMonth, formatDateBR, todayIso } from './dates.js'

test('toSignedCents: abatimento fica negativo; zero e vazio não valem', () => {
	assert.equal(toSignedCents(1234, false), 1234)
	assert.equal(toSignedCents(1234, true), -1234)
	assert.equal(toSignedCents(-1234, false), 1234)
	assert.equal(toSignedCents(0, false), null)
	assert.equal(toSignedCents(null, true), null)
})

test('categoryOptions: esconde arquivadas, menos a atual', () => {
	const groups = [
		{ id: 'g1', name: 'Dia a dia', kind: 'DESPESA', categories: [{ id: 'a', name: 'Mercado' }, { id: 'b', name: 'Velha', archivedAt: '2026-01-01' }] },
		{ id: 'g2', name: 'Arquivado', kind: 'DESPESA', archivedAt: '2026-01-01', categories: [{ id: 'c', name: 'X' }] }
	]
	assert.deepEqual(categoryOptions(groups).map((g) => [g.id, g.categories.map((c) => c.id)]), [['g1', ['a']]])
	assert.deepEqual(categoryOptions(groups, 'b')[0].categories.map((c) => [c.id, c.archived]), [['a', false], ['b', true]])
	assert.deepEqual(categoryOptions(groups, 'c').map((g) => g.id), ['g1', 'g2'])
	assert.equal(categoryIndex(groups).get('c').groupName, 'Arquivado')
})

test('reimbursableCents: só despesa, descontando o já reembolsado', () => {
	assert.equal(reimbursableCents({ amountCents: 10000, reimbursedCents: 4000, reimbursesId: null }), 6000)
	assert.equal(reimbursableCents({ amountCents: 10000, reimbursedCents: 10000, reimbursesId: null }), 0)
	assert.equal(reimbursableCents({ amountCents: -500, reimbursedCents: 0, reimbursesId: null }), 0)
	assert.equal(reimbursableCents({ amountCents: -500, reimbursedCents: 0, reimbursesId: 'x' }), 0)
})

test('listTotals: despesa e receita separadas pelo tipo da categoria; ignorados fora; pendentes à parte', () => {
	const categories = new Map([['mer', { kind: 'DESPESA' }], ['sal', { kind: 'RECEITA' }]])
	const t = listTotals([
		{ amountCents: 1000, categoryId: 'mer', ignoredAt: null },
		{ amountCents: -300, categoryId: 'mer', ignoredAt: null },
		{ amountCents: 500000, categoryId: 'sal', ignoredAt: null },
		{ amountCents: 999, categoryId: 'mer', ignoredAt: '2026-11-01' },
		{ amountCents: 50, categoryId: null, ignoredAt: null },
		{ amountCents: 25, categoryId: null, ignoredAt: null }
	], categories)
	assert.deepEqual(t, { expenseCents: 700, revenueCents: 500000, pendingCount: 2, pendingCents: 75 })
})

test('datas: mês vizinho, formato BR e hoje em São Paulo', () => {
	assert.deepEqual(shiftMonth(2026, 12, 1), { year: 2027, month: 1 })
	assert.deepEqual(shiftMonth(2026, 1, -1), { year: 2025, month: 12 })
	assert.deepEqual(shiftMonth(2026, 5, 0), { year: 2026, month: 5 })
	assert.equal(formatDateBR('2026-11-05'), '05/11/2026')
	assert.equal(formatDateBR('x'), '')
	// 01/12/2026 02:00 UTC = 30/11/2026 23:00 em São Paulo
	assert.equal(todayIso(new Date('2026-12-01T02:00:00Z')), '2026-11-30')
})

test('sameKey e groupBySameKey: agrupa pela descrição normalizada', async () => {
	const { sameKey, groupBySameKey } = await import('./transactions.js')
	const tx = (id, over) => ({ id, categoryId: null, ignoredAt: null, reimbursesId: null, amountCents: 100, description: 'X', descriptionNorm: null, ...over })
	assert.equal(sameKey(tx('a', { description: '  Café   Bom ' })), 'café bom')
	assert.equal(sameKey(tx('a', { descriptionNorm: 'dl*uberrides' })), 'dl*uberrides')

	const groups = groupBySameKey([
		tx('1', { description: 'Dl          *Uberridessao Paulobra', descriptionNorm: 'dl*uberrides', amountCents: 3480 }),
		tx('2', { description: 'Dl*uberridessao Paulobra', descriptionNorm: 'dl*uberrides', amountCents: 340 }),
		tx('3', { description: 'Netflix', descriptionNorm: 'netflix', amountCents: 2090, categoryId: 'c' }),
		tx('4', { description: 'Mercado', descriptionNorm: 'mercado', amountCents: 50000 }),
		tx('5', { description: 'Netflix', descriptionNorm: 'netflix', categoryId: 'd' }),
		tx('6', { description: 'Netflix', descriptionNorm: 'netflix', ignoredAt: '2026-11-01' }),
		tx('7', { description: 'Reembolso', descriptionNorm: 'netflix', reimbursesId: '3', amountCents: -100 })
	])
	assert.deepEqual(groups.map((g) => [g.key, g.count, g.totalCents, g.pendingCount, g.categoryIds, g.transactions.map((t) => t.id)]), [
		['dl*uberrides', 2, 3820, 2, [null], ['1', '2']],
		['mercado', 1, 50000, 1, [null], ['4']],
		['netflix', 3, 2190, 0, ['c', 'd', null], ['3', '5', '6']]
	])
	assert.equal(groups[0].label, 'Dl          *Uberridessao Paulobra')
})

test('isAuto e suggestionLabel', async () => {
	const { isAuto, suggestionLabel } = await import('./transactions.js')
	assert.equal(isAuto({ categorySource: 'HISTORY' }), true)
	assert.equal(isAuto({ categorySource: 'RULE' }), true)
	assert.equal(isAuto({ categorySource: 'MANUAL' }), false)
	assert.equal(isAuto({ categorySource: null }), false)
	const cats = new Map([['r', { name: 'Restaurantes' }], ['c', { name: 'Compras' }]])
	assert.equal(suggestionLabel({ categoryId: 'r', source: 'HISTORY', count: 4, total: 6 }, cats), 'Restaurantes (4 de 6 vezes)')
	assert.equal(suggestionLabel({ categoryId: 'r', source: 'HISTORY', count: 1, total: 1 }, cats), 'Restaurantes (1 de 1 vez)')
	assert.equal(suggestionLabel({ categoryId: 'c', source: 'RULE', count: null, total: null }, cats), 'Compras (regra)')
	assert.equal(suggestionLabel({ categoryId: 'x', source: 'RULE' }, cats), null)
	assert.equal(suggestionLabel(null, cats), null)
})
