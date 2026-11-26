import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolvePeriod, parsePeriodCookie, formatPeriodCookie } from './period.js'

const now = { year: 2026, month: 11 }

test('período: URL, depois o cookie, depois o mês atual', () => {
	assert.deepEqual(resolvePeriod({}, undefined, now), { year: 2026, month: 11, monthInUrl: false })
	assert.deepEqual(resolvePeriod({}, '2025-03', now), { year: 2025, month: 3, monthInUrl: false })
	assert.deepEqual(resolvePeriod({ ano: '2024', mes: '7' }, '2025-03', now), { year: 2024, month: 7, monthInUrl: true })
	// Tela só de ano (Resultado ?ano=2024): o mês vem do cookie.
	assert.deepEqual(resolvePeriod({ ano: '2024' }, '2025-03', now), { year: 2024, month: 3, monthInUrl: false })
	// Outro ano sem cookie: janeiro.
	assert.deepEqual(resolvePeriod({ ano: '2024' }, undefined, now), { year: 2024, month: 1, monthInUrl: false })
	// Cookie ou URL inválidos são ignorados.
	assert.deepEqual(resolvePeriod({ ano: 'x', mes: '13' }, 'lixo', now), { year: 2026, month: 11, monthInUrl: false })
})

test('período: cookie', () => {
	assert.equal(formatPeriodCookie(2026, 3), '2026-03')
	assert.deepEqual(parsePeriodCookie('2026-03'), { year: 2026, month: 3 })
	for (const bad of [undefined, '', '2026-13', '2026-00', '1999-01', '2026-3', '2026-03; x=1']) assert.equal(parsePeriodCookie(bad), null)
})
