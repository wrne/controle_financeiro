import { db } from '../../../infra/db/database-connection.js'
import { and, asc, desc, eq, sql } from 'drizzle-orm'
import { periods } from '../../../infra/db/schemas.js'
import { applyUserFilter, withUser } from '../../../infra/repositories/_base-repository.js'
import { invoiceDates } from '../period-dates.js'

export const periodColumns = {
	id: periods.id,
	accountId: periods.accountId,
	cashYear: periods.cashYear,
	cashMonth: periods.cashMonth,
	startDate: periods.startDate,
	closingDate: periods.closingDate,
	dueDate: periods.dueDate,
	createdAt: periods.createdAt,
	updatedAt: periods.updatedAt
}

// Totais da fatura: lançamentos não ignorados (o total pesa no mês de caixa), quantos e quantos sem categoria.
const periodTotals = {
	totalCents: sql`(select coalesce(sum(t.amount_cents), 0) from transactions t
		where t.period_id = "periods"."id" and t.ignored_at is null)`.mapWith(Number),
	transactionCount: sql`(select count(*) from transactions t where t.period_id = "periods"."id")`.mapWith(Number),
	pendingCount: sql`(select count(*) from transactions t
		where t.period_id = "periods"."id" and t.ignored_at is null and t.category_id is null)`.mapWith(Number),
	importCount: sql`(select count(*) from import_batches b where b.period_id = "periods"."id")`.mapWith(Number)
}

export async function getAllPeriodsRepo({ accountId, year } = {}) {
	const conditions = []
	if (accountId) conditions.push(eq(periods.accountId, accountId))
	if (year) conditions.push(eq(periods.cashYear, year))
	return db.select({ ...periodColumns, ...periodTotals }).from(periods)
		.where(await applyUserFilter(periods, conditions.length ? and(...conditions) : null))
		.orderBy(desc(periods.cashYear), desc(periods.cashMonth), asc(periods.accountId))
}

export async function getPeriodByIdRepo(id) {
	const rows = await db.select({ ...periodColumns, ...periodTotals }).from(periods).where(await applyUserFilter(periods, eq(periods.id, id)))
	return rows[0]
}

/**
 * Fatura do cartão no mês de caixa (cria se ainda não existir, com as datas calculadas pelos dias da conta).
 * @param {{ id: string, closingDay: number, dueDay: number }} account conta de cartão já conferida
 */
export async function ensurePeriodRepo(account, year, month, tx = db) {
	const values = await withUser({ accountId: account.id, ...invoiceDates(account, year, month) })
	await tx.insert(periods).values(values).onConflictDoNothing({ target: [periods.accountId, periods.cashYear, periods.cashMonth] })
	const rows = await tx.select(periodColumns).from(periods).where(await applyUserFilter(periods, and(
		eq(periods.accountId, account.id), eq(periods.cashYear, year), eq(periods.cashMonth, month)
	)))
	return rows[0]
}
