import { db } from '../../../infra/db/database-connection.js'
import { and, asc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm'
import { categories, categoryGroups, categorizationRules, transactions } from '../../../infra/db/schemas.js'
import { applyUserFilter, insert, updateById } from '../../../infra/repositories/_base-repository.js'

export const ruleColumns = {
	id: categorizationRules.id,
	matchType: categorizationRules.matchType,
	pattern: categorizationRules.pattern,
	categoryId: categorizationRules.categoryId,
	mode: categorizationRules.mode,
	createdAt: categorizationRules.createdAt,
	updatedAt: categorizationRules.updatedAt
}

// Quantos lançamentos (não ignorados, fora reembolsos) a regra pega hoje. like com escape do padrão.
const matchCount = sql`(select count(*) from transactions t
	where t.user_id = "categorization_rules"."user_id" and t.ignored_at is null and t.reimburses_id is null
	and case when "categorization_rules"."match_type" = 'EXACT' then t.description_norm = "categorization_rules"."pattern"
		else t.description_norm like replace(replace(replace("categorization_rules"."pattern", '\\', '\\\\'), '%', '\\%'), '_', '\\_') || '%' end)`.mapWith(Number)

export async function listRulesRepo() {
	return db.select({ ...ruleColumns, matchCount }).from(categorizationRules)
		.where(await applyUserFilter(categorizationRules))
		.orderBy(asc(categorizationRules.matchType), asc(categorizationRules.pattern))
}

export async function getRuleRepo(id) {
	const rows = await db.select({ ...ruleColumns, matchCount }).from(categorizationRules)
		.where(await applyUserFilter(categorizationRules, eq(categorizationRules.id, id)))
	return rows[0]
}

export async function createRuleRepo(data) {
	const [row] = await insert(categorizationRules, data)
	return getRuleRepo(row.id)
}

export async function updateRuleRepo(id, data) {
	const row = await updateById(categorizationRules, id, data)
	return row ? getRuleRepo(id) : undefined
}

export async function deleteRuleRepo(id) {
	const rows = await db.delete(categorizationRules)
		.where(await applyUserFilter(categorizationRules, eq(categorizationRules.id, id)))
		.returning(ruleColumns)
	return rows[0]
}

/** Regras para decidir (todas do usuário). */
export async function getRulesForDecisionRepo() {
	return db.select(ruleColumns).from(categorizationRules).where(await applyUserFilter(categorizationRules))
}

/** Ids das categorias ativas (categoria e grupo não arquivados). */
export async function getActiveCategoryIdsRepo() {
	const rows = await db.select({ id: categories.id }).from(categories)
		.innerJoin(categoryGroups, eq(categoryGroups.id, categories.groupId))
		.where(await applyUserFilter(categories, and(isNull(categories.archivedAt), isNull(categoryGroups.archivedAt))))
	return new Set(rows.map((r) => r.id))
}

/**
 * Histórico: só o que o usuário classificou (MANUAL), sem ignorados e sem reembolsos (herdam a categoria).
 * @param {string[]} [keys] limita às descrições informadas
 * @returns {Promise<{ descriptionNorm: string, categoryId: string, count: number }[]>}
 */
export async function getHistoryRepo(keys) {
	if (keys && !keys.length) return []
	const conditions = [
		eq(transactions.categorySource, 'MANUAL'), isNull(transactions.ignoredAt), isNull(transactions.reimbursesId),
		isNotNull(transactions.descriptionNorm)
	]
	if (keys) conditions.push(inArray(transactions.descriptionNorm, keys))
	return db.select({
		descriptionNorm: transactions.descriptionNorm,
		categoryId: transactions.categoryId,
		count: sql`count(*)`.mapWith(Number)
	}).from(transactions)
		.where(await applyUserFilter(transactions, and(...conditions)))
		.groupBy(transactions.descriptionNorm, transactions.categoryId)
}

/** Pendentes (sem categoria, não ignorados, fora reembolsos) do escopo: mês de caixa ou lote de importação. */
export async function getPendingForAutoRepo({ year, month, importBatchId } = {}) {
	const conditions = [isNull(transactions.categoryId), isNull(transactions.ignoredAt), isNull(transactions.reimbursesId)]
	if (year !== undefined) conditions.push(eq(transactions.cashYear, year))
	if (month !== undefined) conditions.push(eq(transactions.cashMonth, month))
	if (importBatchId) conditions.push(eq(transactions.importBatchId, importBatchId))
	return db.select({ id: transactions.id, descriptionNorm: transactions.descriptionNorm }).from(transactions)
		.where(await applyUserFilter(transactions, and(...conditions)))
}

/**
 * Grava as classificações automáticas. Só em quem continua pendente (não sobrescreve o que mudou no meio).
 * @param {{ id: string, categoryId: string, source: 'RULE'|'HISTORY' }[]} items
 */
export async function applyAutoRepo(items) {
	const groups = new Map()
	for (const it of items) {
		const key = `${it.categoryId}|${it.source}`
		if (!groups.has(key)) groups.set(key, { categoryId: it.categoryId, source: it.source, ids: [] })
		groups.get(key).ids.push(it.id)
	}
	return db.transaction(async (tx) => {
		let updated = 0
		for (const g of groups.values()) {
			const rows = await tx.update(transactions)
				.set({ categoryId: g.categoryId, categorySource: g.source, updatedAt: new Date() })
				.where(await applyUserFilter(transactions, and(inArray(transactions.id, g.ids), isNull(transactions.categoryId))))
				.returning({ id: transactions.id })
			updated += rows.length
		}
		return updated
	})
}
