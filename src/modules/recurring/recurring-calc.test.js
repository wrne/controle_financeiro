import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
	isActiveIn, occurrenceDate, isDateInMonth, amountFor, applyAmountChange, buildOccurrences, pendingTotals, OCCURRENCE_STATUS
} from './recurring-calc.js'

const aluguel = { id: 'r1', description: 'Aluguel', accountId: 'cc', categoryId: 'moradia', dayOfMonth: 31, startYear: 2026, startMonth: 3, endYear: null, endMonth: null }
const salario = { id: 'r2', description: 'Salário', accountId: 'cc', categoryId: 'renda', dayOfMonth: 5, startYear: 2026, startMonth: 1, endYear: 2026, endMonth: 6 }

test('vigência: início e fim inclusivos; sem fim não tem prazo', () => {
	assert.equal(isActiveIn(aluguel, 2026, 2), false)
	assert.equal(isActiveIn(aluguel, 2026, 3), true)
	assert.equal(isActiveIn(aluguel, 2030, 1), true)
	assert.equal(isActiveIn(salario, 2026, 6), true)
	assert.equal(isActiveIn(salario, 2026, 7), false)
	assert.equal(isActiveIn(salario, 2025, 12), false)
})

test('data: dia 31 vira o último dia em mês curto (fevereiro bissexto inclusive)', () => {
	assert.equal(occurrenceDate(31, 2026, 4), '2026-04-30')
	assert.equal(occurrenceDate(31, 2026, 2), '2026-02-28')
	assert.equal(occurrenceDate(30, 2028, 2), '2028-02-29')
	assert.equal(occurrenceDate(5, 2026, 12), '2026-12-05')
	assert.equal(isDateInMonth('2026-12-31', 2026, 12), true)
	assert.equal(isDateInMonth('2027-01-01', 2026, 12), false)
})

test('valor do mês: versão mais recente que já vale; antes da primeira, a primeira', () => {
	const versions = [
		{ fromYear: 2026, fromMonth: 7, amountCents: 260000 },
		{ fromYear: 2026, fromMonth: 3, amountCents: 250000 },
		{ fromYear: 2027, fromMonth: 1, amountCents: 270000 }
	]
	assert.equal(amountFor(versions, 2026, 3), 250000)
	assert.equal(amountFor(versions, 2026, 6), 250000)
	assert.equal(amountFor(versions, 2026, 7), 260000)
	assert.equal(amountFor(versions, 2026, 12), 260000)
	assert.equal(amountFor(versions, 2027, 5), 270000)
	assert.equal(amountFor(versions, 2026, 1), 250000)
	assert.equal(amountFor([], 2026, 1), null)
})

test('reajuste: vale do mês em diante, os anteriores não mudam e os reajustes posteriores deixam de valer', () => {
	const versions = [
		{ fromYear: 2026, fromMonth: 3, amountCents: 250000 },
		{ fromYear: 2026, fromMonth: 7, amountCents: 260000 },
		{ fromYear: 2027, fromMonth: 1, amountCents: 270000 }
	]
	const after = applyAmountChange(versions, 2026, 11, 280000)
	assert.deepEqual(after, [
		{ fromYear: 2026, fromMonth: 3, amountCents: 250000 },
		{ fromYear: 2026, fromMonth: 7, amountCents: 260000 },
		{ fromYear: 2026, fromMonth: 11, amountCents: 280000 }
	])
	assert.equal(amountFor(after, 2026, 10), 260000)
	assert.equal(amountFor(after, 2026, 11), 280000)
	assert.equal(amountFor(after, 2027, 3), 280000)
	// Reajuste no mesmo mês de uma versão existente substitui o valor dela.
	assert.deepEqual(applyAmountChange(after, 2026, 7, 265000).map((v) => v.amountCents), [250000, 265000])
})

test('ocorrências do mês: a lançar, lançada e pulada; encerrado só aparece se já foi lançado', () => {
	const versions = [
		{ recurringId: 'r1', fromYear: 2026, fromMonth: 3, amountCents: 250000 },
		{ recurringId: 'r2', fromYear: 2026, fromMonth: 1, amountCents: 900000 },
		{ recurringId: 'r3', fromYear: 2026, fromMonth: 1, amountCents: 5000 }
	]
	const pensao = { id: 'r3', description: 'Pensão', accountId: 'cc', categoryId: 'familia', dayOfMonth: 10, startYear: 2026, startMonth: 1, endYear: null, endMonth: null }

	const abril = buildOccurrences({ recurrings: [aluguel, salario, pensao], versions, skips: [{ recurringId: 'r3' }], launched: [{ recurringId: 'r2', id: 't1', date: '2026-04-06', amountCents: 910000 }], year: 2026, month: 4 })
	assert.deepEqual(abril.map((o) => [o.recurringId, o.status, o.date, o.amountCents]), [
		['r2', OCCURRENCE_STATUS.LAUNCHED, '2026-04-06', 900000],
		['r3', OCCURRENCE_STATUS.SKIPPED, '2026-04-10', 5000],
		['r1', OCCURRENCE_STATUS.PENDING, '2026-04-30', 250000]
	])
	assert.equal(abril[0].transactionId, 't1')
	assert.equal(abril[0].launchedAmountCents, 910000)

	const julho = buildOccurrences({ recurrings: [aluguel, salario], versions, skips: [], launched: [], year: 2026, month: 7 })
	assert.deepEqual(julho.map((o) => o.recurringId), ['r1'])
	const julhoLancado = buildOccurrences({ recurrings: [salario], versions, skips: [], launched: [{ recurringId: 'r2', id: 't9', date: '2026-07-05', amountCents: 900000 }], year: 2026, month: 7 })
	assert.equal(julhoLancado[0].status, OCCURRENCE_STATUS.LAUNCHED)
})

test('total a lançar separa despesa e receita pelo grupo da categoria', () => {
	const occ = [
		{ status: 'PENDING', categoryId: 'moradia', amountCents: 250000 },
		{ status: 'PENDING', categoryId: 'renda', amountCents: 900000 },
		{ status: 'LAUNCHED', categoryId: 'moradia', amountCents: 1 },
		{ status: 'SKIPPED', categoryId: 'moradia', amountCents: 1 }
	]
	assert.deepEqual(pendingTotals(occ, (id) => (id === 'renda' ? 'RECEITA' : 'DESPESA')), { count: 2, expenseCents: 250000, revenueCents: 900000 })
})
