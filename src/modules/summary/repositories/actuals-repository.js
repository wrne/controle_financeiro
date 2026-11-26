import { db } from '../../../infra/db/database-connection.js'
import { and, asc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm'
import { closedMonths, transactions } from '../../../infra/db/schemas.js'
import { applyUserFilter } from '../../../infra/repositories/_base-repository.js'

// Realizado = lançamentos categorizados e não ignorados, somados por categoria no mês de caixa.

const total = sql`coalesce(sum(${transactions.amountCents}), 0)`.mapWith(Number)

/** Realizado do mês por categoria: [{ categoryId, amountCents }]. */
export async function getMonthActualsRepo(year, month) {
	return db.select({ categoryId: transactions.categoryId, amountCents: total }).from(transactions)
		.where(await applyUserFilter(transactions, and(
			eq(transactions.cashYear, year), eq(transactions.cashMonth, month),
			isNull(transactions.ignoredAt), isNotNull(transactions.categoryId)
		)))
		.groupBy(transactions.categoryId)
}

/** Realizado do ano por categoria e mês: [{ categoryId, month, amountCents }]. */
export async function getYearActualsRepo(year) {
	return db.select({ categoryId: transactions.categoryId, month: transactions.cashMonth, amountCents: total }).from(transactions)
		.where(await applyUserFilter(transactions, and(
			eq(transactions.cashYear, year), isNull(transactions.ignoredAt), isNotNull(transactions.categoryId)
		)))
		.groupBy(transactions.categoryId, transactions.cashMonth)
}

/** Pendentes (sem categoria, não ignorados) por mês do ano: [{ month, count, amountCents }]. */
export async function getPendingByMonthRepo(year, month) {
	const conditions = [eq(transactions.cashYear, year), isNull(transactions.ignoredAt), isNull(transactions.categoryId)]
	if (month !== undefined) conditions.push(eq(transactions.cashMonth, month))
	return db.select({ month: transactions.cashMonth, count: sql`count(*)`.mapWith(Number), amountCents: total }).from(transactions)
		.where(await applyUserFilter(transactions, and(...conditions)))
		.groupBy(transactions.cashMonth)
}

/** Meses fechados do ano: [1, 2, ...]. */
export async function getClosedMonthsRepo(year) {
	const rows = await db.select({ month: closedMonths.month }).from(closedMonths)
		.where(await applyUserFilter(closedMonths, eq(closedMonths.year, year)))
		.orderBy(asc(closedMonths.month))
	return rows.map((r) => r.month)
}

/** Classificados automaticamente (regra ou histórico) e ainda não confirmados, por mês do ano: [{ month, count }]. */
export async function getAutoByMonthRepo(year) {
	return db.select({ month: transactions.cashMonth, count: sql`count(*)`.mapWith(Number) }).from(transactions)
		.where(await applyUserFilter(transactions, and(
			eq(transactions.cashYear, year), isNull(transactions.ignoredAt), inArray(transactions.categorySource, ['RULE', 'HISTORY'])
		)))
		.groupBy(transactions.cashMonth)
}
