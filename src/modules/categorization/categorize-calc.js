// Categorização semi-automática: decide, para a descrição normalizada de um lançamento pendente, se ele é
// classificado sozinho, se ganha uma sugestão ou se fica sem nada. Funções puras.
//
// Ordem:
//   1. regra explícita exata (AUTO classifica; SUGGEST sugere);
//   2. regra explícita por prefixo no modo AUTO (o prefixo mais longo vence);
//   3. histórico (só o que o usuário classificou à mão):
//      - 2 ou mais classificações, todas na mesma categoria → classifica sozinho;
//      - 1 classificação → sugere;
//      - categorias diferentes → sugere a mais frequente (empate: nada);
//   4. regra por prefixo no modo SUGGEST (ex.: intermediários como iFood, Mercado Livre, Amazon) → sugere.
// Categoria arquivada nunca é usada.

import { basicText } from '../transactions/description-norm.js'

export const MATCH_TYPES = ['EXACT', 'PREFIX']
export const RULE_MODES = ['AUTO', 'SUGGEST']

/**
 * Padrão gravado na regra: minúsculas, sem acento, espaços colapsados e sem espaços em volta de "*".
 * Não corta cidade nem país (a normalização da descrição não é idempotente: "na bra" perderia o "bra").
 * A exata compara com a descrição normalizada como aparece na tela (ex.: "cafe violeta").
 */
export function normalizeRulePattern(text) {
	return basicText(text).replace(/\s*\*\s*/g, '*').slice(0, 200)
}

/**
 * Histórico agregado: Map(descriptionNorm → Map(categoryId → quantidade)).
 * @param {{ descriptionNorm: string, categoryId: string, count: number }[]} rows
 */
export function buildHistory(rows) {
	const history = new Map()
	for (const r of rows) {
		if (!r.descriptionNorm || !r.categoryId) continue
		if (!history.has(r.descriptionNorm)) history.set(r.descriptionNorm, new Map())
		const cats = history.get(r.descriptionNorm)
		cats.set(r.categoryId, (cats.get(r.categoryId) ?? 0) + r.count)
	}
	return history
}

function longestPrefix(rules, key) {
	return rules
		.filter((r) => r.matchType === 'PREFIX' && key.startsWith(r.pattern))
		.sort((a, b) => b.pattern.length - a.pattern.length)[0]
}

/**
 * @param {string} key descrição normalizada do lançamento
 * @param {{ history: Map, rules: { id: string, matchType: string, pattern: string, categoryId: string, mode: string }[],
 *   activeCategories: Set<string> }} context
 * @returns {{ action: 'AUTO'|'SUGGEST', categoryId: string, source: 'RULE'|'HISTORY', ruleId?: string,
 *   count?: number, total?: number } | null}
 */
export function decideCategory(key, { history, rules, activeCategories }) {
	if (!key) return null
	const usable = rules.filter((r) => activeCategories.has(r.categoryId))

	const exact = usable.find((r) => r.matchType === 'EXACT' && r.pattern === key)
	if (exact) return { action: exact.mode === 'AUTO' ? 'AUTO' : 'SUGGEST', categoryId: exact.categoryId, source: 'RULE', ruleId: exact.id }

	const autoPrefix = longestPrefix(usable.filter((r) => r.mode === 'AUTO'), key)
	if (autoPrefix) return { action: 'AUTO', categoryId: autoPrefix.categoryId, source: 'RULE', ruleId: autoPrefix.id }

	const counts = [...(history.get(key) ?? new Map())].filter(([categoryId]) => activeCategories.has(categoryId))
	if (counts.length) {
		const total = counts.reduce((acc, [, n]) => acc + n, 0)
		counts.sort((a, b) => b[1] - a[1])
		const [categoryId, count] = counts[0]
		if (counts.length === 1) return { action: total >= 2 ? 'AUTO' : 'SUGGEST', categoryId, source: 'HISTORY', count, total }
		if (count > counts[1][1]) return { action: 'SUGGEST', categoryId, source: 'HISTORY', count, total }
	}

	const suggestPrefix = longestPrefix(usable.filter((r) => r.mode === 'SUGGEST'), key)
	if (suggestPrefix) return { action: 'SUGGEST', categoryId: suggestPrefix.categoryId, source: 'RULE', ruleId: suggestPrefix.id }

	return null
}

/** Resumo de um conjunto de decisões (para a importação e o botão "classificar pelo histórico"). */
export function summarizeDecisions(decisions) {
	return {
		auto: decisions.filter((d) => d?.action === 'AUTO').length,
		suggested: decisions.filter((d) => d?.action === 'SUGGEST').length,
		none: decisions.filter((d) => !d).length
	}
}
