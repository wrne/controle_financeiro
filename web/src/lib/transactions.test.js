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
