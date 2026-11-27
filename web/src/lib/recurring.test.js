import { test } from 'node:test'
import assert from 'node:assert/strict'
import { daysInMonth, monthLabel, parseMonthInput, toMonthInput } from './recurring.js'

test('recorrentes: dias do mês e rótulo', () => {
	assert.equal(daysInMonth(2026, 2), 28)
	assert.equal(daysInMonth(2028, 2), 29)
	assert.equal(daysInMonth(2026, 12), 31)
	assert.equal(monthLabel(2026, 3), 'mar/2026')
})

test('recorrentes: campo de mês', () => {
	assert.deepEqual(parseMonthInput('2026-11'), { year: 2026, month: 11 })
	assert.equal(parseMonthInput(''), null)
	assert.equal(parseMonthInput('2026-13'), null)
	assert.equal(toMonthInput(2026, 3), '2026-03')
	assert.equal(toMonthInput(null, null), '')
})
