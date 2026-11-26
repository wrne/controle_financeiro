// Regras de tela dos lançamentos (funções puras, testadas).

export const ACCOUNT_TYPE_LABEL = { 1: 'Conta corrente', 2: 'Cartão de crédito' }

/**
 * Valor com sinal a partir do digitado: o usuário digita o valor positivo e marca "abatimento" (estorno,
 * crédito) quando for o caso. Positivo aumenta o realizado da categoria; negativo abate.
 * @param {number|null} cents valor digitado (sem sinal)
 * @param {boolean} credit
 */
export function toSignedCents(cents, credit) {
	if (cents === null || !Number.isInteger(cents) || cents === 0) return null
	const abs = Math.abs(cents)
	return credit ? -abs : abs
}

/**
 * Opções de categoria agrupadas, para o <select>: só categorias e grupos ativos, mais a categoria atual
 * (mesmo arquivada), para não sumir da tela.
 * @param {object[]} groups grupos com categories (GET /category-groups?includeArchived=true)
 * @param {string|null} [currentId]
 */
export function categoryOptions(groups, currentId = null) {
	return groups
		.map((g) => ({
			id: g.id,
			name: g.name,
			kind: g.kind,
			categories: g.categories
				.filter((c) => c.id === currentId || (!c.archivedAt && !g.archivedAt))
				.map((c) => ({ id: c.id, name: c.name, archived: Boolean(c.archivedAt || g.archivedAt) }))
		}))
		.filter((g) => g.categories.length > 0)
}

/** Mapa id → { name, groupName, kind } para mostrar a categoria de cada lançamento. */
export function categoryIndex(groups) {
	const map = new Map()
	for (const g of groups) for (const c of g.categories) map.set(c.id, { name: c.name, groupName: g.name, kind: g.kind })
	return map
}

/** Quanto ainda pode ser reembolsado de uma despesa (centavos, ≥ 0). */
export function reimbursableCents(tx) {
	if (!tx || tx.reimbursesId || tx.amountCents <= 0) return 0
	return Math.max(0, tx.amountCents - (tx.reimbursedCents ?? 0))
}

/**
 * Totais da lista na tela, separados pelo tipo da categoria (somar receita com despesa não faz sentido).
 * Despesas: soma das categorias de despesa (estornos e reembolsos abatem). Receitas: soma das de receita.
 * Ignorados ficam fora; pendentes (sem categoria) aparecem à parte.
 * @param {object[]} transactions
 * @param {Map<string, { kind: string }>} categories categoryIndex(groups)
 */
export function listTotals(transactions, categories) {
	const totals = { expenseCents: 0, revenueCents: 0, pendingCount: 0, pendingCents: 0 }
	for (const t of transactions) {
		if (t.ignoredAt) continue
		if (t.categoryId === null) {
			totals.pendingCount++
			totals.pendingCents += t.amountCents
		} else if (categories.get(t.categoryId)?.kind === 'RECEITA') {
			totals.revenueCents += t.amountCents
		} else {
			totals.expenseCents += t.amountCents
		}
	}
	return totals
}

/**
 * Chave de "iguais": a descrição normalizada que a API grava (sem cidade, parcela, acento), ou, se faltar,
 * a descrição em minúsculas com os espaços colapsados.
 */
export function sameKey(tx) {
	return tx.descriptionNorm || String(tx.description ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
}

/**
 * Lançamentos agrupados pela chave de "iguais" (modo "Agrupado" de Lançamentos; com o filtro de pendentes, é a
 * fila de classificação). Reembolsos ficam fora: usam a categoria da despesa.
 * Ordem: pendentes primeiro, depois os grupos com mais lançamentos e o maior valor.
 * @returns {{ key: string, label: string, count: number, totalCents: number, pendingCount: number,
 *   categoryIds: (string|null)[], transactions: object[] }[]} categoryIds: categorias distintas do grupo (null = pendente)
 */
export function groupBySameKey(transactions) {
	const groups = new Map()
	for (const t of transactions) {
		if (t.reimbursesId) continue
		const key = sameKey(t)
		if (!groups.has(key)) groups.set(key, { key, label: t.description, count: 0, totalCents: 0, pendingCount: 0, categoryIds: [], transactions: [] })
		const g = groups.get(key)
		g.count++
		if (!t.ignoredAt) g.totalCents += t.amountCents
		if (t.categoryId === null && !t.ignoredAt) g.pendingCount++
		if (!g.categoryIds.includes(t.categoryId)) g.categoryIds.push(t.categoryId)
		g.transactions.push(t)
	}
	return [...groups.values()].sort((a, b) =>
		(b.pendingCount > 0) - (a.pendingCount > 0) || b.count - a.count || Math.abs(b.totalCents) - Math.abs(a.totalCents) || a.key.localeCompare(b.key))
}

/** Classificado sozinho (regra ou histórico) e ainda não confirmado. */
export function isAuto(tx) {
	return tx.categorySource === 'RULE' || tx.categorySource === 'HISTORY'
}

/**
 * Texto da sugestão de categoria: "Restaurantes (4 de 6 vezes)" ou "Compras (regra)".
 * @param {{ categoryId: string, source: string, count: number|null, total: number|null }|null} suggestion
 * @param {Map<string, { name: string }>} categories categoryIndex(groups)
 */
export function suggestionLabel(suggestion, categories) {
	const name = suggestion ? categories.get(suggestion.categoryId)?.name : null
	if (!name) return null
	if (suggestion.source === 'RULE') return `${name} (regra)`
	return `${name} (${suggestion.count} de ${suggestion.total} ${suggestion.total === 1 ? 'vez' : 'vezes'})`
}
