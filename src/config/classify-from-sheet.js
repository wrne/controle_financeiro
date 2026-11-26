// Classifica os lançamentos importados das faturas que ainda estão pendentes, usando o histórico categorizado
// da planilha original (aba "Realizado - Credito"). Nunca troca uma categoria já dada.
// Uso: npm run classify-from-sheet -- <login> [--apply] [arquivo]
// Sem --apply, só mostra o que faria. Padrão do arquivo: "dados/Planejamento Anual - 2026.xlsx" (fora do git).
import 'dotenv/config'
import fs from 'node:fs'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { db } from '../infra/db/database-connection.js'
import { users, categories, categoryGroups, transactions } from '../infra/db/schemas.js'
import { readFirstSheetRows } from '../modules/imports/xlsx-rows.js'
import { SHEET_NAME, parseSheetHistory, matchFromHistory } from '../modules/imports/sheet-history.js'

async function run() {
	const args = process.argv.slice(2)
	const apply = args.includes('--apply')
	const [login, file = 'dados/Planejamento Anual - 2026.xlsx'] = args.filter((a) => a !== '--apply')
	if (!login) throw new Error('Usage: npm run classify-from-sheet -- <login> [--apply] [file.xlsx]')
	if (!fs.existsSync(file)) throw new Error(`File not found: ${file}`)

	const [user] = await db.select({ id: users.id }).from(users).where(eq(users.login, login.trim().toLowerCase()))
	if (!user) throw new Error(`User "${login}" not found.`)

	const history = parseSheetHistory(await readFirstSheetRows(fs.readFileSync(file), SHEET_NAME))
	const userCategories = (await db.select({
		id: categories.id, name: categories.name, groupName: categoryGroups.name,
		catArchived: categories.archivedAt, groupArchived: categoryGroups.archivedAt
	}).from(categories).innerJoin(categoryGroups, eq(categoryGroups.id, categories.groupId))
		.where(eq(categories.userId, user.id)))
		.map((c) => ({ id: c.id, name: c.name, groupName: c.groupName, archived: Boolean(c.catArchived || c.groupArchived) }))

	const pending = await db.select({
		id: transactions.id, date: transactions.date, amountCents: transactions.amountCents,
		description: transactions.description, cashYear: transactions.cashYear, cashMonth: transactions.cashMonth
	}).from(transactions).where(and(
		eq(transactions.userId, user.id), eq(transactions.source, 'IMPORT'),
		isNull(transactions.categoryId), isNull(transactions.ignoredAt)
	))

	const { matches, skipped } = matchFromHistory({ transactions: pending, history, categories: userCategories })

	const monthOf = new Map(pending.map((t) => [t.id, `${t.cashYear}-${String(t.cashMonth).padStart(2, '0')}`]))
	const perMonth = {}
	for (const t of pending) perMonth[monthOf.get(t.id)] = { pending: (perMonth[monthOf.get(t.id)]?.pending ?? 0) + 1, matched: perMonth[monthOf.get(t.id)]?.matched ?? 0 }
	for (const m of matches) perMonth[monthOf.get(m.id)].matched++
	const perCategory = {}
	for (const m of matches) perCategory[m.category] = (perCategory[m.category] ?? 0) + 1

	console.log(`Histórico da planilha: ${history.length} linhas. Pendentes importados: ${pending.length}. Classificáveis: ${matches.length}.`)
	console.log('Por mês de caixa (classificáveis/pendentes):', Object.keys(perMonth).sort().map((k) => `${k} ${perMonth[k].matched}/${perMonth[k].pending}`).join(' | '))
	console.log('Por categoria:', Object.entries(perCategory).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '))
	console.log(`Ficam pendentes: ${skipped.notInSheet} fora da planilha, ${skipped.noCategory} sem categoria na planilha, ${skipped.ambiguous} ambíguos.`)
	if (skipped.unknownCategory.length) console.log('Categorias da planilha sem correspondente:', skipped.unknownCategory.join(', '))

	if (!apply) {
		console.log('Nada gravado (rode com --apply para gravar).')
		return
	}

	const byCategory = new Map()
	for (const m of matches) byCategory.set(m.categoryId, [...(byCategory.get(m.categoryId) ?? []), m.id])
	const updated = await db.transaction(async (tx) => {
		let n = 0
		for (const [categoryId, ids] of byCategory) {
			const rows = await tx.update(transactions).set({ categoryId, categorySource: 'MANUAL', updatedAt: new Date() })
				.where(and(eq(transactions.userId, user.id), inArray(transactions.id, ids), isNull(transactions.categoryId)))
				.returning({ id: transactions.id })
			n += rows.length
		}
		return n
	})
	console.log(`Gravado: ${updated} lançamento(s) classificado(s).`)
}

run()
	.then(() => process.exit(0))
	.catch((error) => {
		console.error(error.message)
		process.exit(1)
	})
