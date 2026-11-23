import { test } from 'node:test'
import assert from 'node:assert/strict'
import { invoiceDates, clampedDate, addDays, daysInMonth } from './period-dates.js'

test('fatura: fecha 9 e vence 16 → mesmo mês, começa no dia seguinte ao fechamento anterior', () => {
	assert.deepEqual(invoiceDates({ closingDay: 9, dueDay: 16 }, 2026, 11), {
		cashYear: 2026, cashMonth: 11, startDate: '2026-10-10', closingDate: '2026-11-09', dueDate: '2026-11-16'
	})
})

test('fatura: fechamento depois do vencimento no calendário → fecha no mês anterior', () => {
	assert.deepEqual(invoiceDates({ closingDay: 28, dueDay: 5 }, 2026, 11), {
		cashYear: 2026, cashMonth: 11, startDate: '2026-09-29', closingDate: '2026-10-28', dueDate: '2026-11-05'
	})
})

test('fatura: virada de ano', () => {
	assert.deepEqual(invoiceDates({ closingDay: 9, dueDay: 16 }, 2027, 1), {
		cashYear: 2027, cashMonth: 1, startDate: '2026-12-10', closingDate: '2027-01-09', dueDate: '2027-01-16'
	})
	assert.deepEqual(invoiceDates({ closingDay: 25, dueDay: 2 }, 2027, 1), {
		cashYear: 2027, cashMonth: 1, startDate: '2026-11-26', closingDate: '2026-12-25', dueDate: '2027-01-02'
	})
})

test('fatura: dia 31 vira o último dia do mês (fevereiro, ano bissexto, meses de 30 dias)', () => {
	assert.deepEqual(invoiceDates({ closingDay: 31, dueDay: 10 }, 2026, 3), {
		cashYear: 2026, cashMonth: 3, startDate: '2026-02-01', closingDate: '2026-02-28', dueDate: '2026-03-10'
	})
	assert.equal(invoiceDates({ closingDay: 31, dueDay: 10 }, 2028, 3).closingDate, '2028-02-29')
	assert.equal(invoiceDates({ closingDay: 20, dueDay: 31 }, 2026, 4).dueDate, '2026-04-30')
	assert.equal(invoiceDates({ closingDay: 20, dueDay: 31 }, 2026, 2).dueDate, '2026-02-28')
})

test('faturas seguidas não se sobrepõem nem deixam buraco', () => {
	for (const account of [{ closingDay: 9, dueDay: 16 }, { closingDay: 31, dueDay: 8 }, { closingDay: 29, dueDay: 5 }]) {
		let prev = invoiceDates(account, 2025, 12)
		for (let m = 1; m <= 24; m++) {
			const year = 2026 + Math.floor((m - 1) / 12)
			const cur = invoiceDates(account, year, ((m - 1) % 12) + 1)
			assert.equal(cur.startDate, addDays(prev.closingDate, 1), `${JSON.stringify(account)} ${year}-${cur.cashMonth}`)
			assert.ok(cur.startDate <= cur.closingDate && cur.closingDate <= cur.dueDate)
			prev = cur
		}
	}
})

test('fatura: dias inválidos', () => {
	for (const account of [{ closingDay: 10, dueDay: 10 }, { closingDay: 0, dueDay: 10 }, { closingDay: 32, dueDay: 10 }, { closingDay: null, dueDay: 10 }]) {
		assert.throws(() => invoiceDates(account, 2026, 1))
	}
})

test('helpers de data', () => {
	assert.equal(daysInMonth(2026, 2), 28)
	assert.equal(daysInMonth(2028, 2), 29)
	assert.equal(clampedDate(2026, 6, 31), '2026-06-30')
	assert.equal(addDays('2026-12-31', 1), '2027-01-01')
})
