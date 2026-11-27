import { db } from '../../../infra/db/database-connection.js'
import { and, desc, eq, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm'
import { transactions } from '../../../infra/db/schemas.js'
import { applyUserFilter, insert } from '../../../infra/repositories/_base-repository.js'
import { getStorage } from '../../../utils/context-utils.js'

// Colunas devolvidas ao cliente (sem user_id), mais quanto já foi reembolsado da despesa.
export const transactionColumns = {
	id: transactions.id,
	accountId: transactions.accountId,
	periodId: transactions.periodId,
	date: transactions.date,
	description: transactions.description,
	descriptionNorm: transactions.descriptionNorm,
	amountCents: transactions.amountCents,
	cashYear: transactions.cashYear,
	cashMonth: transactions.cashMonth,
	categoryId: transactions.categoryId,
	categorySource: transactions.categorySource,
	installmentNumber: transactions.installmentNumber,
	installmentTotal: transactions.installmentTotal,
	cardLast4: transactions.cardLast4,
	note: transactions.note,
	ignoredAt: transactions.ignoredAt,
	reimbursesId: transactions.reimbursesId,
	source: transactions.source,
	importBatchId: transactions.importBatchId,
	recurringId: transactions.recurringId,
	createdAt: transactions.createdAt,
	updatedAt: transactions.updatedAt
}

function withReimbursed(userId) {
	return {
		...transactionColumns,
		// Nomes explícitos: dentro da subconsulta, uma coluna sem tabela ("id") seria a do reembolso, não a de fora.
		reimbursedCents: sql`(select coalesce(sum(-r.amount_cents), 0) from transactions r
			where r.reimburses_id = "transactions"."id" and r.user_id = ${userId})`.mapWith(Number)
	}
}

// A subconsulta dos reembolsos também filtra pelo usuário logado.
async function currentUserId() {
	return (await getStorage()).userId
}

export async function listTransactionsRepo({ year, month, accountId, categoryId, periodId, pending, ignored, auto, limit = 500, offset = 0 } = {}) {
	const conditions = []
	if (year !== undefined) conditions.push(eq(transactions.cashYear, year))
	if (month !== undefined) conditions.push(eq(transactions.cashMonth, month))
	if (accountId) conditions.push(eq(transactions.accountId, accountId))
	if (categoryId) conditions.push(eq(transactions.categoryId, categoryId))
	if (periodId) conditions.push(eq(transactions.periodId, periodId))
	if (pending !== undefined) conditions.push(pending ? isNull(transactions.categoryId) : isNotNull(transactions.categoryId))
	if (ignored !== undefined) conditions.push(ignored ? isNotNull(transactions.ignoredAt) : isNull(transactions.ignoredAt))
	// auto: classificados por regra ou histórico e ainda não confirmados.
	if (auto !== undefined) conditions.push(auto ? inArray(transactions.categorySource, ['RULE', 'HISTORY']) : or(isNull(transactions.categorySource), eq(transactions.categorySource, 'MANUAL')))

	return db.select(withReimbursed(await currentUserId())).from(transactions)
		.where(await applyUserFilter(transactions, conditions.length ? and(...conditions) : null))
		.orderBy(desc(transactions.date), desc(transactions.createdAt))
		.limit(limit).offset(offset)
}

export async function getTransactionByIdRepo(id) {
	const rows = await db.select(withReimbursed(await currentUserId())).from(transactions)
		.where(await applyUserFilter(transactions, eq(transactions.id, id)))
	return rows[0]
}

export async function getTransactionsByIdsRepo(ids) {
	return db.select(transactionColumns).from(transactions)
		.where(await applyUserFilter(transactions, inArray(transactions.id, ids)))
}

/** Soma (positiva) dos reembolsos ligados à despesa, sem contar excludeId. */
export async function sumReimbursementsRepo(originalId, excludeId = null) {
	const conditions = [eq(transactions.reimbursesId, originalId)]
	if (excludeId) conditions.push(ne(transactions.id, excludeId))
	const rows = await db.select({ value: sql`coalesce(sum(-${transactions.amountCents}), 0)`.mapWith(Number) }).from(transactions)
		.where(await applyUserFilter(transactions, and(...conditions)))
	return rows[0].value
}

export async function createTransactionRepo(data) {
	const rows = await insert(transactions, data)
	return getTransactionByIdRepo(rows[0].id)
}

/**
 * Atualiza um lançamento. Se a categoria mudar, os reembolsos ligados a ele acompanham (mesma transação).
 */
export async function updateTransactionRepo(id, data) {
	await db.transaction(async (tx) => {
		await tx.update(transactions).set({ ...data, updatedAt: new Date() })
			.where(await applyUserFilter(transactions, eq(transactions.id, id)))
		if (data.categoryId !== undefined) {
			await tx.update(transactions).set({ categoryId: data.categoryId, categorySource: data.categorySource ?? null, updatedAt: new Date() })
				.where(await applyUserFilter(transactions, eq(transactions.reimbursesId, id)))
		}
	})
	return getTransactionByIdRepo(id)
}

/** Põe a categoria (ou null = pendente) em vários lançamentos e nos reembolsos ligados a eles. Conta como manual. */
export async function categorizeRepo(ids, categoryId) {
	const rows = await db.update(transactions).set({ categoryId, categorySource: categoryId ? 'MANUAL' : null, updatedAt: new Date() })
		.where(await applyUserFilter(transactions, or(inArray(transactions.id, ids), inArray(transactions.reimbursesId, ids))))
		.returning({ id: transactions.id })
	return rows.length
}

export async function deleteTransactionRepo(id) {
	const rows = await db.delete(transactions).where(await applyUserFilter(transactions, eq(transactions.id, id)))
		.returning(transactionColumns)
	return rows[0]
}
