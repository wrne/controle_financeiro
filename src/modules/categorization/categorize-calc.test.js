import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decideCategory, buildHistory, normalizeRulePattern, summarizeDecisions } from './categorize-calc.js'

const activeCategories = new Set(['rest', 'merc', 'comp', 'assin', 'outros'])
const history = buildHistory([
	{ descriptionNorm: 'cafe violeta', categoryId: 'rest', count: 46 },
	{ descriptionNorm: 'padaria nova', categoryId: 'rest', count: 1 },
	{ descriptionNorm: 'ifd*cicero mendes dos', categoryId: 'rest', count: 4 },
	{ descriptionNorm: 'ifd*cicero mendes dos', categoryId: 'merc', count: 2 },
	{ descriptionNorm: 'empate', categoryId: 'rest', count: 1 },
	{ descriptionNorm: 'empate', categoryId: 'merc', count: 1 },
	{ descriptionNorm: 'amazonprimebr', categoryId: 'assin', count: 8 },
	{ descriptionNorm: 'loja velha', categoryId: 'arquivada', count: 5 },
	{ descriptionNorm: 'loja meio velha', categoryId: 'arquivada', count: 5 },
	{ descriptionNorm: 'loja meio velha', categoryId: 'comp', count: 1 }
])
const rules = [
	{ id: 'r-ifd', matchType: 'PREFIX', pattern: 'ifd*', categoryId: 'rest', mode: 'SUGGEST' },
	{ id: 'r-amz', matchType: 'PREFIX', pattern: 'amazon', categoryId: 'comp', mode: 'SUGGEST' },
	{ id: 'r-ml', matchType: 'PREFIX', pattern: 'mercadolivre*', categoryId: 'comp', mode: 'SUGGEST' },
	{ id: 'r-exata', matchType: 'EXACT', pattern: 'padaria nova', categoryId: 'merc', mode: 'AUTO' },
	{ id: 'r-auto-prefixo', matchType: 'PREFIX', pattern: 'posto', categoryId: 'outros', mode: 'AUTO' },
	{ id: 'r-sug-exata', matchType: 'EXACT', pattern: 'cafe violeta', categoryId: 'merc', mode: 'SUGGEST' },
	{ id: 'r-arq', matchType: 'EXACT', pattern: 'loja velha', categoryId: 'arquivada', mode: 'AUTO' }
]
const ctx = { history, rules: [], activeCategories }
const ctxRules = { history, rules, activeCategories }

test('histórico: 2+ classificações iguais classifica; 1 só sugere; diferentes sugere a mais frequente', () => {
	assert.deepEqual(decideCategory('cafe violeta', ctx), { action: 'AUTO', categoryId: 'rest', source: 'HISTORY', count: 46, total: 46 })
	assert.deepEqual(decideCategory('padaria nova', ctx), { action: 'SUGGEST', categoryId: 'rest', source: 'HISTORY', count: 1, total: 1 })
	assert.deepEqual(decideCategory('ifd*cicero mendes dos', ctx), { action: 'SUGGEST', categoryId: 'rest', source: 'HISTORY', count: 4, total: 6 })
	assert.equal(decideCategory('empate', ctx), null)
	assert.equal(decideCategory('nunca vista', ctx), null)
	assert.equal(decideCategory('', ctx), null)
})

test('histórico: categoria arquivada não conta', () => {
	assert.equal(decideCategory('loja velha', ctx), null)
	assert.deepEqual(decideCategory('loja meio velha', ctx), { action: 'SUGGEST', categoryId: 'comp', source: 'HISTORY', count: 1, total: 1 })
	assert.equal(decideCategory('loja velha', ctxRules), null) // a regra também aponta para arquivada
})

test('regras: exata vem antes do histórico; prefixo AUTO classifica; prefixo SUGGEST só sem histórico', () => {
	assert.deepEqual(decideCategory('padaria nova', ctxRules), { action: 'AUTO', categoryId: 'merc', source: 'RULE', ruleId: 'r-exata' })
	assert.deepEqual(decideCategory('cafe violeta', ctxRules), { action: 'SUGGEST', categoryId: 'merc', source: 'RULE', ruleId: 'r-sug-exata' })
	assert.deepEqual(decideCategory('posto shell', ctxRules), { action: 'AUTO', categoryId: 'outros', source: 'RULE', ruleId: 'r-auto-prefixo' })
	// Intermediários: sugestão pelo prefixo quando não há histórico...
	assert.deepEqual(decideCategory('ifd*pizzaria nova', ctxRules), { action: 'SUGGEST', categoryId: 'rest', source: 'RULE', ruleId: 'r-ifd' })
	assert.deepEqual(decideCategory('mercadolivre*loja x', ctxRules), { action: 'SUGGEST', categoryId: 'comp', source: 'RULE', ruleId: 'r-ml' })
	assert.deepEqual(decideCategory('amazonmktplc*qualquer', ctxRules), { action: 'SUGGEST', categoryId: 'comp', source: 'RULE', ruleId: 'r-amz' })
	// ...e o histórico vence o prefixo (Prime é assinatura, não compra).
	assert.deepEqual(decideCategory('amazonprimebr', ctxRules).categoryId, 'assin')
	assert.equal(decideCategory('amazonprimebr', ctxRules).action, 'AUTO')
	assert.equal(decideCategory('ifd*cicero mendes dos', ctxRules).source, 'HISTORY')
})

test('padrão da regra e resumo', () => {
	assert.equal(normalizeRulePattern('Café  Violeta', 'EXACT'), 'cafe violeta')
	assert.equal(normalizeRulePattern('jambu churrasco na bra', 'EXACT'), 'jambu churrasco na bra') // não corta de novo
	assert.equal(normalizeRulePattern('IFD *', 'PREFIX'), 'ifd*')
	assert.equal(normalizeRulePattern('  Mercado  Livre ', 'PREFIX'), 'mercado livre')
	assert.deepEqual(summarizeDecisions([{ action: 'AUTO' }, { action: 'SUGGEST' }, null, { action: 'AUTO' }]), { auto: 2, suggested: 1, none: 1 })
})
