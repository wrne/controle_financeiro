import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseSheetHistory, resolveSheetCategory, matchFromHistory } from './sheet-history.js'

// Dados sintéticos no formato da aba "Realizado - Credito": blocos de 4 colunas separados por uma vazia.
const d = (iso) => new Date(`${iso}T00:00:00Z`)
const rows = [
	['Data', 'Descrição', 'Categoria', 'Valor', null, 'data', 'lançamento', 'Categoria', 'valor'],
	[d('2026-01-08'), 'Padaria Boa', 'Restaurantes', 14, null, d('2026-02-06'), 'PADARIA BOA SAO PAULO BRA', 'res', 7],
	[d('2025-10-28'), 'Loja Exemplo 04/21', 'Compras Parceladas', 239.9, null, d('2026-02-07'), 'Mensalidade - Plano do cartão', null, 66.5],
	[d('2026-01-09'), 'Mercado Bom', 'Mercado', 50, null, d('2026-02-08'), 'Farmácia X', 'Saúde', 50],
	[d('2026-01-10'), 'Sem Categoria', null, 30, null, d('2026-02-09'), 'Algo', 'Categoria Que Não Existe', 12],
	[null, null, null, null, null, d('2026-02-08'), 'Mercado Bom', 'Mercado', 50]
]
const categories = [
	{ id: 'rest', name: 'Restaurantes', groupName: 'Dia a dia', archived: false },
	{ id: 'parc', name: 'Compras Parceladas', groupName: 'Dia a dia', archived: false },
	{ id: 'merc', name: 'Mercado', groupName: 'Dia a dia', archived: false },
	{ id: 'saude', name: 'Saúde', groupName: 'Dia a dia', archived: false },
	{ id: 'outros-dia', name: 'Outros', groupName: 'Dia a dia', archived: false },
	{ id: 'outros-fixas', name: 'Outros', groupName: 'Despesas fixas', archived: false },
	{ id: 'banco', name: 'Banco', groupName: 'Despesas fixas', archived: false },
	{ id: 'velha', name: 'Velha', groupName: 'Dia a dia', archived: true }
]

test('histórico da planilha: lê todos os blocos', () => {
	const h = parseSheetHistory(rows)
	assert.equal(h.length, 9)
	assert.deepEqual(h[0], { date: '2026-01-08', amountCents: 1400, description: 'Padaria Boa', descriptionNorm: 'padaria boa', category: 'Restaurantes' })
	assert.equal(h.find((x) => x.description.startsWith('Mensalidade')).category, null)
})

test('categoria da planilha: grupo do cartão, apelidos, tarifa e nomes repetidos', () => {
	assert.equal(resolveSheetCategory('Restaurantes', 'x', categories), 'rest')
	assert.equal(resolveSheetCategory('res', 'x', categories), 'rest')
	assert.equal(resolveSheetCategory('mercado', 'x', categories), 'merc')
	assert.equal(resolveSheetCategory('Outros', 'x', categories), 'outros-dia') // "Outros" do cartão é o do Dia a dia
	assert.equal(resolveSheetCategory(null, 'mensalidade - plano do cartao', categories), 'banco')
	assert.equal(resolveSheetCategory(null, 'reducao mensalidade - plano do cartao', categories), 'banco')
	assert.equal(resolveSheetCategory(null, 'raia drogasil', categories), null)
	assert.equal(resolveSheetCategory('Velha', 'x', categories), null) // arquivada
	assert.equal(resolveSheetCategory('Não Existe', 'x', categories), null)
})

test('casamento: data + valor, descrição desempata, dúvida fica pendente', () => {
	const history = parseSheetHistory(rows)
	const tx = (id, date, amountCents, description) => ({ id, date, amountCents, description })
	const { matches, skipped } = matchFromHistory({
		history,
		categories,
		transactions: [
			tx('a', '2026-01-08', 1400, 'Padaria Boasao Paulobra'),
			tx('b', '2025-10-28', 23990, 'Loja Exemplo           Sao Paulo     Bra'), // parcela: data da compra original
			tx('c', '2026-02-07', 6650, 'Mensalidade - Plano Do Cartão'),
			tx('d', '2026-02-08', 5000, 'Mercado Bomsao Paulobra'), // dois candidatos (Mercado e Saúde): a descrição decide
			tx('e', '2026-02-08', 5000, 'Outra Lojasao Paulobra'), // mesmos candidatos, nenhum com a descrição: pendente
			tx('f', '2026-03-01', 999, 'Não Está'),
			tx('g', '2026-01-10', 3000, 'Sem Categoria'),
			tx('h', '2026-02-09', 1200, 'Algo')
		]
	})
	assert.deepEqual(matches.map((m) => [m.id, m.categoryId]), [['a', 'rest'], ['b', 'parc'], ['c', 'banco'], ['d', 'merc']])
	assert.deepEqual(skipped, { notInSheet: 1, noCategory: 1, ambiguous: 1, unknownCategory: ['Categoria Que Não Existe'] })
})
