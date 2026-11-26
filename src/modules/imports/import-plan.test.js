import { test } from 'node:test'
import assert from 'node:assert/strict'
import { withHashes, planImport, summarizeLines } from './import-plan.js'

const line = (over = {}) => ({
	date: '2026-11-04', description: 'Padaria Boa Vistasao Paulobra', amountCents: 1475, kind: 'PURCHASE',
	installmentNumber: null, installmentTotal: null, cardLast4: '1234', ...over
})

test('hash: estável na reimportação e sensível a valor, parcela e cartão', () => {
	const [a] = withHashes([line()])
	const [b] = withHashes([line({ description: '  PADARIA   Boa Vistasao Paulobra ' })])
	assert.equal(a.dedupHash, b.dedupHash)
	assert.match(a.dedupHash, /^[0-9a-f]{64}$/)
	assert.equal(a.descriptionNorm, 'padaria boa vista')
	for (const over of [{ amountCents: 1476 }, { cardLast4: '9999' }, { date: '2026-11-05' }, { installmentNumber: 2, installmentTotal: 12 }]) {
		assert.notEqual(withHashes([line(over)])[0].dedupHash, a.dedupHash)
	}
})

test('hash: duas compras idênticas no mesmo arquivo ficam separadas (ocorrência)', () => {
	const hashed = withHashes([line(), line(), line({ amountCents: 700 })])
	assert.equal(new Set(hashed.map((l) => l.dedupHash)).size, 3)
	// A primeira ocorrência tem o mesmo hash de uma linha sozinha.
	assert.equal(hashed[0].dedupHash, withHashes([line()])[0].dedupHash)
})

test('plano: novas, já importadas e as que sumiram da fatura aberta', () => {
	const first = withHashes([line(), line({ amountCents: 700 }), line({ description: 'Cancelada', amountCents: 300 })])
	const existing = first.map((l, i) => ({ id: `t${i}`, dedupHash: l.dedupHash }))

	// Reimportação: a cancelada sumiu e entrou uma compra nova.
	const second = withHashes([line(), line({ amountCents: 700 }), line({ description: 'Nova', amountCents: 999 })])
	const plan = planImport({ lines: second, existingHashes: new Set(existing.map((e) => e.dedupHash)), periodRows: existing })
	assert.deepEqual(plan.toInsert.map((l) => l.description), ['Nova'])
	assert.equal(plan.duplicates.length, 2)
	assert.deepEqual(plan.missing.map((m) => m.id), ['t2'])

	// Mesmo arquivo de novo: nada a fazer.
	const again = planImport({ lines: first, existingHashes: new Set(existing.map((e) => e.dedupHash)), periodRows: existing })
	assert.deepEqual([again.toInsert.length, again.duplicates.length, again.missing.length], [0, 3, 0])

	// Linha já importada em outra fatura da conta conta como duplicada, e não como sumida desta.
	const other = planImport({ lines: first, existingHashes: new Set([first[0].dedupHash]), periodRows: [] })
	assert.deepEqual([other.toInsert.length, other.duplicates.length, other.missing.length], [2, 1, 0])
})

test('resumo das linhas', () => {
	const s = summarizeLines([
		line(), line({ kind: 'CREDIT', amountCents: -100 }), line({ kind: 'FEE', cardLast4: '0001' }),
		line({ installmentNumber: 1, installmentTotal: 3, cardLast4: null })
	])
	assert.deepEqual(s, { count: 4, purchases: 2, credits: 1, fees: 1, installments: 1, cards: ['0001', '1234'] })
})

test('conferência: confere, saldo da fatura anterior ou diferença', async () => {
	const { checkTotals } = await import('./import-plan.js')
	assert.deepEqual(checkTotals({ headerTotalCents: 1000, linesTotalCents: 1000, paymentCents: -900, previousTotalCents: null }),
		{ totalStatus: 'MATCH', differenceCents: 0, carryOverCents: 0 })
	// Agosto: R$ 6.122,32; pago R$ 5.946,85; setembro traz R$ 175,47 a mais no cabeçalho.
	assert.deepEqual(checkTotals({ headerTotalCents: 732247, linesTotalCents: 714700, paymentCents: -594685, previousTotalCents: 612232 }),
		{ totalStatus: 'CARRY', differenceCents: 17547, carryOverCents: 17547 })
	// Sem a fatura anterior importada, não dá para explicar a diferença.
	assert.equal(checkTotals({ headerTotalCents: 732247, linesTotalCents: 714700, paymentCents: -594685, previousTotalCents: null }).totalStatus, 'MISMATCH')
	assert.equal(checkTotals({ headerTotalCents: 732247, linesTotalCents: 714700, paymentCents: -500000, previousTotalCents: 612232 }).totalStatus, 'MISMATCH')
	assert.equal(checkTotals({ headerTotalCents: null, linesTotalCents: 1, paymentCents: 0, previousTotalCents: null }).totalStatus, null)
})

test('vencimento: adiado para o dia útil seguinte ainda confere', async () => {
	const { dueDateMatches } = await import('./import-plan.js')
	assert.equal(dueDateMatches('2026-11-16', '2026-11-15'), true) // dia 15 caiu num domingo
	assert.equal(dueDateMatches('2026-02-18', '2026-02-15'), true) // carnaval
	assert.equal(dueDateMatches('2026-11-15', '2026-11-15'), true)
	assert.equal(dueDateMatches('2026-11-15', '2026-11-16'), false)
	assert.equal(dueDateMatches('2026-11-25', '2026-11-16'), false)
})
