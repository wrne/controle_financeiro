import { db } from '../../../infra/db/database-connection.js'
import { and, eq } from 'drizzle-orm'
import { closedMonths } from '../../../infra/db/schemas.js'
import { applyUserFilter, withUser } from '../../../infra/repositories/_base-repository.js'

export async function closeMonthRepo(year, month) {
	await db.insert(closedMonths).values(await withUser({ year, month }))
		.onConflictDoNothing({ target: [closedMonths.userId, closedMonths.year, closedMonths.month] })
}

export async function reopenMonthRepo(year, month) {
	await db.delete(closedMonths).where(await applyUserFilter(closedMonths, and(eq(closedMonths.year, year), eq(closedMonths.month, month))))
}

export async function isMonthClosedRepo(year, month) {
	const rows = await db.select({ id: closedMonths.id }).from(closedMonths)
		.where(await applyUserFilter(closedMonths, and(eq(closedMonths.year, year), eq(closedMonths.month, month))))
	return rows.length > 0
}
