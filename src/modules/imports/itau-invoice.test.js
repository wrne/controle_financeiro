import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseItauInvoice, excelDateToIso, toCents, lineKind, parseInstallment, InvoiceFormatError } from './itau-invoice.js'

// Planilha sintética no formato do Itaú (sem dados pessoais reais). Colunas a partir de B, como no arquivo.
function sheet({ header = 'Valor (parcial)', total = 155.5, lines } = {}) {
	return [
		[null, ' '],
		[],
		[null, 'Nome', 'Fulano de Tal'],
		[null, 'Agência', 'AG-SEGREDO'],
		[null, 'Conta', 'CC-SEGREDO'],
		[],
		[],
		[null, 'Fatura Aberta - Novembro/2026'],
		[null, 'Cartão', null, null, null, null, header, null, 'Vencimento'],
		[null, 'Cartão Teste Mastercard - final 1234', null, null, null, null, total, null, 46342],
		[],
		[],
		[null, 'Lançamentos'],
		[null, 'Data', 'Lançamento', 'Parcelamento', 'Valor', null, 'Titularidade', 'Nome', 'Tipo do cartão', 'Número do cartão'],
		...(lines ?? [
			[null, 46310, 'Pagamento Com Saldo', null, -900, null, 'Titular', 'Fulano', 'Físico', '****1234'],
			[null, 46330, 'Padaria Boa Vistasao Paulobra', null, 14.75, null, 'Titular', 'Fulano', 'Físico', '****1234'],
			[null, 46330, 'Credito Prov Contestacao', null, -40, null, 'Titular', 'Fulano', 'Físico', '****1234'],
			[null, 46303, 'Mensalidade - Plano Do Cartão', null, 66.5, null, 'Titular', 'Fulano', 'Físico', '****1234'],
			[null, 46141, 'Loja Exemplo           Sao Paulo     Bra', 'Parcela 7 de 10', 114.25, null, 'Titular', 'Fulano', 'Virtual', '****9876']
		]),
		[],
		[null, 'Importante saber'],
		[null, 'As compras recentes levam até 48 horas para aparecer na fatura.']
	]
}

test('fatura: cabeçalho, conferência do total e tipos de linha', () => {
	const inv = parseItauInvoice(sheet())
	assert.equal(inv.dueDate, '2026-11-16')
	assert.equal(inv.partial, true)
	assert.equal(inv.cardFinal, '1234')
	assert.equal(inv.paymentCount, 1)
	assert.equal(inv.headerTotalCents, 15550)
	assert.equal(inv.linesTotalCents, 1475 - 4000 + 6650 + 11425)
	assert.equal(inv.totalMatches, true)
	assert.deepEqual(inv.lines.map((l) => [l.date, l.kind, l.amountCents, l.cardLast4]), [
		['2026-11-04', 'PURCHASE', 1475, '1234'],
		['2026-11-04', 'CREDIT', -4000, '1234'],
		['2026-10-08', 'FEE', 6650, '1234'],
		['2026-04-29', 'PURCHASE', 11425, '9876']
	])
	// Parcela vem do campo próprio, com a data da compra original.
	assert.deepEqual([inv.lines[3].installmentNumber, inv.lines[3].installmentTotal], [7, 10])
	assert.equal(inv.lines[3].description, 'Loja Exemplo Sao Paulo Bra')
	// Nada do cabeçalho pessoal sai do leitor.
	assert.equal(JSON.stringify(inv).includes('Fulano'), false)
	assert.equal(JSON.stringify(inv).includes('SEGREDO'), false)
	assert.equal(inv.paymentCents, -90000)
})

test('fatura: total do cabeçalho que não bate e fatura fechada', () => {
	const inv = parseItauInvoice(sheet({ header: 'Valor total', total: 100 }))
	assert.equal(inv.partial, false)
	assert.equal(inv.totalMatches, false)
})

test('fatura: formato inesperado dá erro claro', () => {
	assert.throws(() => parseItauInvoice([[null, 'qualquer coisa']]), InvoiceFormatError)
	assert.throws(() => parseItauInvoice(sheet({ lines: [] })), /no transactions/)
	const semVencimento = sheet().map((r) => r.map((v) => (v === 'Vencimento' ? 'Outro' : v)))
	assert.throws(() => parseItauInvoice(semVencimento), /due date/)
})

test('fatura: datas, valores, parcela e tipo', () => {
	assert.equal(excelDateToIso(46342), '2026-11-16')
	assert.equal(excelDateToIso(new Date(Date.UTC(2026, 10, 16))), '2026-11-16')
	assert.equal(excelDateToIso('16/11/2026'), '2026-11-16')
	assert.equal(excelDateToIso('x'), null)
	assert.equal(toCents(48.9), 4890)
	assert.equal(toCents(0.1 + 0.2), 30)
	assert.equal(toCents('R$ 1.234,56'), 123456)
	assert.equal(toCents('-33,25'), -3325)
	assert.equal(toCents('abc'), null)
	assert.deepEqual(parseInstallment('Parcela 13 de 21'), { installmentNumber: 13, installmentTotal: 21 })
	assert.deepEqual(parseInstallment('Parcela 3 de 2'), { installmentNumber: null, installmentTotal: null })
	assert.deepEqual(parseInstallment(null), { installmentNumber: null, installmentTotal: null })
	assert.equal(lineKind('Pagamento Com Saldo', -100), 'PAYMENT')
	assert.equal(lineKind('Redução Mensalidade - Plano Do Cartão', -3325), 'CREDIT')
	assert.equal(lineKind('Itaú Avisa', 799), 'FEE')
	assert.equal(lineKind('Pagamentos Online Ltda', 100), 'PURCHASE')
})
