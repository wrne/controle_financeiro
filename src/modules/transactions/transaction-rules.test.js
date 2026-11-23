import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cashMonthOfDate, reimbursementError } from './transaction-rules.js'

test('conta corrente: o mês de caixa é o mês da data (sem fuso: a data já é do dia local)', () => {
	assert.deepEqual(cashMonthOfDate('2026-11-30'), { cashYear: 2026, cashMonth: 11 })
	assert.deepEqual(cashMonthOfDate('2026-12-01'), { cashYear: 2026, cashMonth: 12 })
	assert.deepEqual(cashMonthOfDate('2027-01-01'), { cashYear: 2027, cashMonth: 1 })
})

test('reembolso: válido até o valor da despesa, somando os anteriores', () => {
	const original = { amountCents: 10000, reimbursesId: null }
	assert.equal(reimbursementError({ original, amountCents: -4000, otherReimbursedCents: 0 }), null)
	assert.equal(reimbursementError({ original, amountCents: -6000, otherReimbursedCents: 4000 }), null)
	assert.match(reimbursementError({ original, amountCents: -6001, otherReimbursedCents: 4000 }), /exceed/)
})

test('reembolso: sinal e tipo da despesa', () => {
	const original = { amountCents: 10000, reimbursesId: null }
	assert.match(reimbursementError({ original, amountCents: 100, otherReimbursedCents: 0 }), /negative/)
	assert.match(reimbursementError({ original: { amountCents: -500, reimbursesId: null }, amountCents: -100, otherReimbursedCents: 0 }), /expense/)
	assert.match(reimbursementError({ original: { amountCents: 500, reimbursesId: 'x' }, amountCents: -100, otherReimbursedCents: 0 }), /cannot be reimbursed/)
	assert.match(reimbursementError({ original: undefined, amountCents: -100, otherReimbursedCents: 0 }), /not found/)
})
