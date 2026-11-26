import { db } from '../../../infra/db/database-connection.js'
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm'
import { importBatches, periods, transactions } from '../../../infra/db/schemas.js'
import { applyUserFilter, withUser } from '../../../infra/repositories/_base-repository.js'
import { ensurePeriodRepo, periodColumns } from '../../periods/repositories/periods-repository.js'

export const batchColumns = {
	id: importBatches.id,
	accountId: importBatches.accountId,
	periodId: importBatches.periodId,
	cashYear: periods.cashYear,
	cashMonth: periods.cashMonth,
	fileName: importBatches.fileName,
	dueDate: importBatches.dueDate,
	partial: importBatches.partial,
	headerTotalCents: importBatches.headerTotalCents,
	linesTotalCents: importBatches.linesTotalCents,
	insertedCount: importBatches.insertedCount,
	duplicateCount: importBatches.duplicateCount,
	removedCount: importBatches.removedCount,
	createdAt: importBatches.createdAt
}

/** Fatura da conta no mês de caixa, se já existir (a prévia não cria nada). */
export async function findPeriodRepo(accountId, year, month) {
	const rows = await db.select(periodColumns).from(periods).where(await applyUserFilter(periods, and(
		eq(periods.accountId, accountId), eq(periods.cashYear, year), eq(periods.cashMonth, month)
	)))
	return rows[0]
}

/** Hashes (entre os informados) que já existem na conta, em qualquer fatura. */
export async function findExistingHashesRepo(accountId, hashes) {
	if (!hashes.length) return new Set()
	const rows = await db.select({ hash: transactions.dedupHash }).from(transactions)
		.where(await applyUserFilter(transactions, and(eq(transactions.accountId, accountId), inArray(transactions.dedupHash, hashes))))
	return new Set(rows.map((r) => r.hash))
}

/** Lançamentos importados de uma fatura, com o total já reembolsado de cada um. */
export async function getPeriodImportedRepo(periodId) {
	return db.select({
		id: transactions.id,
		dedupHash: transactions.dedupHash,
		date: transactions.date,
		description: transactions.description,
		amountCents: transactions.amountCents,
		categoryId: transactions.categoryId,
		reimbursementCount: sql`(select count(*) from transactions r where r.reimburses_id = "transactions"."id")`.mapWith(Number)
	}).from(transactions)
		.where(await applyUserFilter(transactions, and(eq(transactions.periodId, periodId), eq(transactions.source, 'IMPORT'))))
		.orderBy(desc(transactions.date))
}

/**
 * Grava a importação numa transação do banco: fatura (cria se faltar), lote, lançamentos novos e remoção
 * dos que sumiram do arquivo. Linha que outra importação gravou no meio do caminho é pulada (onConflictDoNothing).
 * @returns {Promise<{ batch: object, period: object, insertedCount: number, removedCount: number }>}
 */
export async function executeImportRepo({ account, cashYear, cashMonth, batch, lines, removeIds }) {
	return db.transaction(async (tx) => {
		const period = await ensurePeriodRepo(account, cashYear, cashMonth, tx)

		const [created] = await tx.insert(importBatches)
			.values(await withUser({ ...batch, accountId: account.id, periodId: period.id, insertedCount: 0, removedCount: 0 }))
			.returning({ id: importBatches.id })

		let insertedCount = 0
		if (lines.length) {
			const values = []
			for (const l of lines) {
				values.push(await withUser({
					accountId: account.id,
					periodId: period.id,
					importBatchId: created.id,
					date: l.date,
					description: l.description,
					descriptionNorm: l.descriptionNorm,
					dedupHash: l.dedupHash,
					amountCents: l.amountCents,
					cashYear,
					cashMonth,
					installmentNumber: l.installmentNumber,
					installmentTotal: l.installmentTotal,
					cardLast4: l.cardLast4,
					source: 'IMPORT'
				}))
			}
			const inserted = await tx.insert(transactions).values(values)
				.onConflictDoNothing({ target: [transactions.accountId, transactions.dedupHash] })
				.returning({ id: transactions.id })
			insertedCount = inserted.length
		}

		let removedCount = 0
		if (removeIds.length) {
			const removed = await tx.delete(transactions).where(await applyUserFilter(transactions, and(
				inArray(transactions.id, removeIds), eq(transactions.periodId, period.id), eq(transactions.source, 'IMPORT')
			))).returning({ id: transactions.id })
			removedCount = removed.length
		}

		await tx.update(importBatches)
			.set({ insertedCount, removedCount, duplicateCount: batch.duplicateCount + (lines.length - insertedCount), updatedAt: new Date() })
			.where(eq(importBatches.id, created.id))

		return { batchId: created.id, period, insertedCount, removedCount }
	})
}

export async function listBatchesRepo({ accountId, periodId, year } = {}) {
	const conditions = []
	if (accountId) conditions.push(eq(importBatches.accountId, accountId))
	if (periodId) conditions.push(eq(importBatches.periodId, periodId))
	if (year) conditions.push(eq(periods.cashYear, year))
	return db.select(batchColumns).from(importBatches)
		.innerJoin(periods, eq(periods.id, importBatches.periodId))
		.where(await applyUserFilter(importBatches, conditions.length ? and(...conditions) : null))
		.orderBy(desc(periods.cashYear), desc(periods.cashMonth), asc(importBatches.accountId), desc(importBatches.createdAt))
}

export async function getBatchRepo(id) {
	const rows = await db.select(batchColumns).from(importBatches)
		.innerJoin(periods, eq(periods.id, importBatches.periodId))
		.where(await applyUserFilter(importBatches, eq(importBatches.id, id)))
	return rows[0]
}

/** Quantos reembolsos apontam para lançamentos deste lote. */
export async function countBatchReimbursementsRepo(batchId) {
	const rows = await db.select({ value: sql`count(*)`.mapWith(Number) }).from(transactions)
		.where(await applyUserFilter(transactions, sql`${transactions.reimbursesId} in (select id from transactions where import_batch_id = ${batchId})`))
	return rows[0].value
}

/** Desfaz a importação: apaga os lançamentos que ela criou e o próprio lote. */
export async function deleteBatchRepo(id) {
	return db.transaction(async (tx) => {
		const removed = await tx.delete(transactions)
			.where(await applyUserFilter(transactions, eq(transactions.importBatchId, id)))
			.returning({ id: transactions.id })
		await tx.delete(importBatches).where(await applyUserFilter(importBatches, eq(importBatches.id, id)))
		return removed.length
	})
}

/**
 * Total do cabeçalho da fatura do mês de caixa anterior, se ela já foi importada fechada (não parcial).
 * Serve para explicar a diferença do total quando a anterior não foi paga inteira.
 */
export async function findPreviousInvoiceTotalRepo(accountId, year, month) {
	const prev = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 }
	const rows = await db.select({ total: importBatches.headerTotalCents }).from(importBatches)
		.innerJoin(periods, eq(periods.id, importBatches.periodId))
		.where(await applyUserFilter(importBatches, and(
			eq(importBatches.accountId, accountId), eq(importBatches.partial, false),
			eq(periods.cashYear, prev.year), eq(periods.cashMonth, prev.month)
		)))
		.orderBy(desc(importBatches.createdAt))
		.limit(1)
	return rows[0]?.total ?? null
}
