import { db } from '../../../infra/db/database-connection.js'
import { and, asc, eq, gt, isNotNull, or, sql } from 'drizzle-orm'
import { recurringAmounts, recurringSkips, recurringTransactions, transactions } from '../../../infra/db/schemas.js'
import { applyUserFilter, updateById, withUser } from '../../../infra/repositories/_base-repository.js'

export const recurringColumns = {
	id: recurringTransactions.id,
	accountId: recurringTransactions.accountId,
	categoryId: recurringTransactions.categoryId,
	description: recurringTransactions.description,
	dayOfMonth: recurringTransactions.dayOfMonth,
	startYear: recurringTransactions.startYear,
	startMonth: recurringTransactions.startMonth,
	endYear: recurringTransactions.endYear,
	endMonth: recurringTransactions.endMonth,
	note: recurringTransactions.note,
	createdAt: recurringTransactions.createdAt,
	updatedAt: recurringTransactions.updatedAt
}

const versionColumns = {
	recurringId: recurringAmounts.recurringId,
	fromYear: recurringAmounts.fromYear,
	fromMonth: recurringAmounts.fromMonth,
	amountCents: recurringAmounts.amountCents
}

// Quantos lançamentos o recorrente já gerou.
const launchedCount = sql`(select count(*) from transactions t
	where t.recurring_id = "recurring_transactions"."id" and t.user_id = "recurring_transactions"."user_id")`.mapWith(Number)

export async function listRecurringRepo() {
	return db.select({ ...recurringColumns, launchedCount }).from(recurringTransactions)
		.where(await applyUserFilter(recurringTransactions))
		.orderBy(asc(recurringTransactions.dayOfMonth), asc(recurringTransactions.description))
}

export async function getRecurringRepo(id) {
	const rows = await db.select({ ...recurringColumns, launchedCount }).from(recurringTransactions)
		.where(await applyUserFilter(recurringTransactions, eq(recurringTransactions.id, id)))
	return rows[0]
}

/** Versões de valor (todas do usuário, ou só de um recorrente), da mais antiga para a mais nova. */
export async function listVersionsRepo(recurringId = null) {
	return db.select(versionColumns).from(recurringAmounts)
		.where(await applyUserFilter(recurringAmounts, recurringId ? eq(recurringAmounts.recurringId, recurringId) : null))
		.orderBy(asc(recurringAmounts.fromYear), asc(recurringAmounts.fromMonth))
}

/** Cria o recorrente com o primeiro valor (a partir do mês de início). */
export async function createRecurringRepo({ amountCents, ...data }) {
	const id = await db.transaction(async (tx) => {
		const [row] = await tx.insert(recurringTransactions).values(await withUser(data)).returning({ id: recurringTransactions.id })
		await tx.insert(recurringAmounts).values(await withUser({ recurringId: row.id, fromYear: data.startYear, fromMonth: data.startMonth, amountCents }))
		return row.id
	})
	return getRecurringRepo(id)
}

export async function updateRecurringRepo(id, data) {
	const row = await updateById(recurringTransactions, id, data)
	return row ? getRecurringRepo(id) : undefined
}

export async function deleteRecurringRepo(id) {
	const rows = await db.delete(recurringTransactions)
		.where(await applyUserFilter(recurringTransactions, eq(recurringTransactions.id, id)))
		.returning(recurringColumns)
	return rows[0]
}

/**
 * Reajuste: o valor vale de fromYear/fromMonth em diante; as versões posteriores são removidas (os meses seguintes
 * seguem este valor). Os meses anteriores não mudam. Aceita uma transação de fora (db.transaction).
 */
export async function setAmountFromRepo(recurringId, fromYear, fromMonth, amountCents, tx = db) {
	await tx.delete(recurringAmounts).where(await applyUserFilter(recurringAmounts, and(
		eq(recurringAmounts.recurringId, recurringId),
		or(gt(recurringAmounts.fromYear, fromYear), and(eq(recurringAmounts.fromYear, fromYear), gt(recurringAmounts.fromMonth, fromMonth)))
	)))
	await tx.insert(recurringAmounts).values(await withUser({ recurringId, fromYear, fromMonth, amountCents }))
		.onConflictDoUpdate({
			target: [recurringAmounts.recurringId, recurringAmounts.fromYear, recurringAmounts.fromMonth],
			set: { amountCents, updatedAt: new Date() }
		})
}

/** Pulos do mês (todos os recorrentes). */
export async function listSkipsRepo(year, month) {
	return db.select({ recurringId: recurringSkips.recurringId }).from(recurringSkips)
		.where(await applyUserFilter(recurringSkips, and(eq(recurringSkips.year, year), eq(recurringSkips.month, month))))
}

export async function setSkipRepo(recurringId, year, month, skipped) {
	if (skipped) {
		await db.insert(recurringSkips).values(await withUser({ recurringId, year, month }))
			.onConflictDoNothing({ target: [recurringSkips.recurringId, recurringSkips.year, recurringSkips.month] })
	} else {
		await db.delete(recurringSkips).where(await applyUserFilter(recurringSkips, and(
			eq(recurringSkips.recurringId, recurringId), eq(recurringSkips.year, year), eq(recurringSkips.month, month)
		)))
	}
}

/** Lançamentos do mês de caixa gerados por recorrentes. */
export async function listLaunchedRepo(year, month) {
	return db.select({ id: transactions.id, recurringId: transactions.recurringId, date: transactions.date, amountCents: transactions.amountCents })
		.from(transactions)
		.where(await applyUserFilter(transactions, and(
			isNotNull(transactions.recurringId), eq(transactions.cashYear, year), eq(transactions.cashMonth, month)
		)))
}

/** Cria o lançamento do recorrente e, se pedido, grava o reajuste, tudo na mesma transação. */
export async function launchRepo(transaction, amountChange = null) {
	return db.transaction(async (tx) => {
		const [row] = await tx.insert(transactions).values(await withUser(transaction)).returning({ id: transactions.id })
		if (amountChange) {
			await setAmountFromRepo(transaction.recurringId, amountChange.fromYear, amountChange.fromMonth, amountChange.amountCents, tx)
		}
		return row.id
	})
}


/**
 * Recorrente nascido de um lançamento: cria o recorrente, o primeiro valor (a partir do mês dele) e liga o lançamento.
 * Com transaction (dados), cria o lançamento; com transactionId, liga um que já existe. Tudo na mesma transação.
 * @returns {Promise<{ recurringId: string, transactionId: string }>}
 */
export async function createRecurringFromTransactionRepo(recurringData, amountCents, { transaction, transactionId }) {
	return db.transaction(async (tx) => {
		const [rec] = await tx.insert(recurringTransactions).values(await withUser(recurringData)).returning({ id: recurringTransactions.id })
		await tx.insert(recurringAmounts).values(await withUser({
			recurringId: rec.id, fromYear: recurringData.startYear, fromMonth: recurringData.startMonth, amountCents
		}))
		let id = transactionId
		if (transaction) {
			const [row] = await tx.insert(transactions).values(await withUser({ ...transaction, recurringId: rec.id })).returning({ id: transactions.id })
			id = row.id
		} else {
			await tx.update(transactions).set({ recurringId: rec.id, updatedAt: new Date() })
				.where(await applyUserFilter(transactions, eq(transactions.id, transactionId)))
		}
		return { recurringId: rec.id, transactionId: id }
	})
}
