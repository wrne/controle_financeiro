import { AppError } from '../../../utils/app-error.js'
import { assertReferences } from '../../../infra/repositories/ownership-repository.js'
import { decideCategory, buildHistory, normalizeRulePattern, summarizeDecisions } from '../categorize-calc.js'
import {
	listRulesRepo, getRuleRepo, createRuleRepo, updateRuleRepo, deleteRuleRepo,
	getRulesForDecisionRepo, getActiveCategoryIdsRepo, getHistoryRepo, getPendingForAutoRepo, applyAutoRepo
} from '../repositories/categorization-repository.js'

/** Contexto de decisão para um conjunto de descrições normalizadas. */
async function decisionContext(keys) {
	const unique = [...new Set(keys.filter(Boolean))]
	const [historyRows, rules, activeCategories] = await Promise.all([
		getHistoryRepo(unique), getRulesForDecisionRepo(), getActiveCategoryIdsRepo()
	])
	return { history: buildHistory(historyRows), rules, activeCategories }
}

/**
 * Decisão para cada descrição normalizada (sem gravar nada).
 * @param {string[]} keys
 * @returns {Promise<Map<string, object|null>>}
 */
export async function decideForKeys(keys) {
	const context = await decisionContext(keys)
	return new Map([...new Set(keys)].map((k) => [k, decideCategory(k, context)]))
}

/**
 * Sugestão para os lançamentos pendentes da lista (o que seria AUTO também aparece como sugestão: ainda
 * não foi aplicado). Reembolsos e ignorados não recebem sugestão.
 */
export async function withSuggestions(rows) {
	const pending = rows.filter((r) => r.categoryId === null && !r.ignoredAt && !r.reimbursesId && r.descriptionNorm)
	if (!pending.length) return rows.map((r) => ({ ...r, suggestion: null }))
	const decisions = await decideForKeys(pending.map((r) => r.descriptionNorm))
	return rows.map((r) => {
		const d = r.categoryId === null && !r.ignoredAt && !r.reimbursesId ? decisions.get(r.descriptionNorm) : null
		return { ...r, suggestion: d ? { categoryId: d.categoryId, action: d.action, source: d.source, count: d.count ?? null, total: d.total ?? null } : null }
	})
}

/**
 * Classifica sozinho os pendentes do escopo (mês de caixa ou lote de importação) quando a decisão é AUTO.
 * @returns {Promise<{ auto: number, suggested: number, none: number, applied: number }>}
 */
export async function autoCategorize(scope) {
	const pending = await getPendingForAutoRepo(scope)
	const decisions = await decideForKeys(pending.map((p) => p.descriptionNorm))
	const list = pending.map((p) => ({ id: p.id, decision: p.descriptionNorm ? decisions.get(p.descriptionNorm) : null }))
	const toApply = list.filter((x) => x.decision?.action === 'AUTO')
		.map((x) => ({ id: x.id, categoryId: x.decision.categoryId, source: x.decision.source }))
	const applied = toApply.length ? await applyAutoRepo(toApply) : 0
	return { ...summarizeDecisions(list.map((x) => x.decision)), applied }
}

// --- Regras explícitas ---

async function assertActiveCategory(categoryId) {
	const { category } = await assertReferences({ category: categoryId })
	if (category.archivedAt) throw new AppError(400, 'category is archived')
}

function cleanPattern(pattern, matchType) {
	const normalized = normalizeRulePattern(pattern, matchType)
	if (!normalized) throw new AppError(400, 'pattern is empty after normalization')
	if (matchType === 'PREFIX' && normalized.replace(/[^a-z0-9]/g, '').length < 2) throw new AppError(400, 'prefix too short (at least 2 letters or digits)')
	return normalized
}

export async function getRules() {
	return listRulesRepo()
}

export async function createRule({ matchType, pattern, categoryId, mode }) {
	await assertActiveCategory(categoryId)
	return createRuleRepo({ matchType, pattern: cleanPattern(pattern, matchType), categoryId, mode })
}

export async function updateRule(id, data) {
	const current = await getRuleRepo(id)
	if (!current) throw new AppError(404, 'rule not found')
	if (data.categoryId) await assertActiveCategory(data.categoryId)
	const matchType = data.matchType ?? current.matchType
	if (data.pattern !== undefined || data.matchType !== undefined) data.pattern = cleanPattern(data.pattern ?? current.pattern, matchType)
	return updateRuleRepo(id, data)
}

export async function deleteRule(id) {
	const row = await deleteRuleRepo(id)
	if (!row) throw new AppError(404, 'rule not found')
	return row
}
