// Histórico categorizado da planilha original (aba "Realizado - Credito") e casamento com os lançamentos
// importados das faturas. Funções puras.
//
// A aba tem blocos de 4 colunas (Data, Descrição, Categoria, Valor), um por fatura, separados por uma coluna vazia.
// O casamento é por data da compra + valor exatos (as parcelas repetem a data da compra original, mas trazem a
// mesma categoria). Se houver mais de um candidato com categorias diferentes, a descrição desempata; se ainda
// houver dúvida, o lançamento fica pendente.

import { normalizeDescription, basicText } from '../transactions/description-norm.js'
import { excelDateToIso, toCents } from './itau-invoice.js'

export const SHEET_NAME = 'Realizado - Credito'

// Nomes da planilha digitados de outro jeito.
const CATEGORY_ALIASES = { res: 'restaurantes' }
// Na planilha, tarifas do cartão ficavam sem categoria; na carga inicial, foram para "Banco".
const FEE_RE = /^(mensalidade - plano|reducao mensalidade - plano|anuidade|estorno de anuidade|itau avisa)/
const FEE_CATEGORY = 'banco'
// Grupo de onde vêm as categorias do cartão ("Gastos Crédito" da planilha).
const CARD_GROUP = 'dia a dia'

/**
 * @param {Array<Array<any>>} rows linhas da aba (índices a partir de 0, coluna A = 0)
 * @returns {{ date: string, amountCents: number, description: string, descriptionNorm: string, category: string|null }[]}
 */
export function parseSheetHistory(rows) {
	const header = rows[0] ?? []
	const starts = []
	header.forEach((v, c) => { if (basicText(v) === 'data') starts.push(c) })

	const history = []
	for (const c of starts) {
		for (let r = 1; r < rows.length; r++) {
			const row = rows[r] ?? []
			const date = excelDateToIso(row[c])
			const amountCents = toCents(row[c + 3])
			const description = typeof row[c + 1] === 'string' ? row[c + 1].trim() : String(row[c + 1] ?? '').trim()
			if (!date || amountCents === null || !description) continue
			const category = typeof row[c + 2] === 'string' && row[c + 2].trim() ? row[c + 2].trim() : null
			history.push({ date, amountCents, description, descriptionNorm: normalizeDescription(description), category })
		}
	}
	return history
}

/**
 * Categoria do usuário para um nome da planilha. Procura primeiro no grupo do cartão (Dia a dia), depois um nome
 * único entre os grupos ativos. Tarifa sem categoria vai para Banco.
 * @param {string|null} name categoria na planilha
 * @param {string} descriptionNorm descrição normalizada da linha
 * @param {{ id: string, name: string, groupName: string, archived: boolean }[]} categories do usuário
 * @returns {string|null} id da categoria
 */
export function resolveSheetCategory(name, descriptionNorm, categories) {
	let key = name ? basicText(name) : null
	if (key && CATEGORY_ALIASES[key]) key = CATEGORY_ALIASES[key]
	if (!key && FEE_RE.test(descriptionNorm)) key = FEE_CATEGORY
	if (!key) return null

	const active = categories.filter((c) => !c.archived && basicText(c.name) === key)
	const inCardGroup = active.filter((c) => basicText(c.groupName) === CARD_GROUP)
	if (inCardGroup.length === 1) return inCardGroup[0].id
	return active.length === 1 ? active[0].id : null
}

const squash = (s) => s.replace(/[^a-z0-9]/g, '')

/**
 * @param {{ transactions: { id: string, date: string, amountCents: number, description: string }[],
 *   history: ReturnType<typeof parseSheetHistory>, categories: object[] }} input
 * @returns {{ matches: { id: string, categoryId: string, category: string }[],
 *   skipped: { notInSheet: number, noCategory: number, ambiguous: number, unknownCategory: string[] } }}
 */
export function matchFromHistory({ transactions, history, categories }) {
	const byKey = new Map()
	for (const h of history) {
		const key = `${h.date}|${h.amountCents}`
		if (!byKey.has(key)) byKey.set(key, [])
		byKey.get(key).push(h)
	}

	const matches = []
	const skipped = { notInSheet: 0, noCategory: 0, ambiguous: 0, unknownCategory: new Set() }
	for (const t of transactions) {
		let candidates = byKey.get(`${t.date}|${t.amountCents}`) ?? []
		if (!candidates.length) { skipped.notInSheet++; continue }

		const resolved = (list) => [...new Set(list.map((h) => resolveSheetCategory(h.category, h.descriptionNorm, categories)))]
		let ids = resolved(candidates)
		if (ids.length > 1) {
			const prefix = squash(normalizeDescription(t.description)).slice(0, 8)
			candidates = candidates.filter((h) => squash(h.descriptionNorm).slice(0, 8) === prefix)
			ids = resolved(candidates)
		}
		if (ids.length !== 1) { skipped.ambiguous++; continue }
		if (!ids[0]) {
			const names = candidates.map((h) => h.category).filter(Boolean)
			if (names.length) names.forEach((n) => skipped.unknownCategory.add(n))
			else skipped.noCategory++
			continue
		}
		matches.push({ id: t.id, categoryId: ids[0], category: categories.find((c) => c.id === ids[0]).name })
	}
	return { matches, skipped: { ...skipped, unknownCategory: [...skipped.unknownCategory] } }
}
