import { db } from '../../../infra/db/database-connection.js'
import { asc, eq, isNull } from 'drizzle-orm'
import { accounts, transactions } from '../../../infra/db/schemas.js'
import { applyUserFilter, insert, updateById } from '../../../infra/repositories/_base-repository.js'

// Colunas devolvidas ao cliente (sem user_id).
export const accountColumns = {
	id: accounts.id,
	name: accounts.name,
	type: accounts.type,
	closingDay: accounts.closingDay,
	dueDay: accounts.dueDay,
	archivedAt: accounts.archivedAt,
	createdAt: accounts.createdAt,
	updatedAt: accounts.updatedAt
}

function strip({ userId, ...row }) {
	return row
}

export async function getAllAccountsRepo({ includeArchived = false } = {}) {
	const condition = includeArchived ? null : isNull(accounts.archivedAt)
	return db.select(accountColumns).from(accounts)
		.where(await applyUserFilter(accounts, condition))
		.orderBy(asc(accounts.type), asc(accounts.name))
}

export async function getAccountByIdRepo(id) {
	const rows = await db.select(accountColumns).from(accounts).where(await applyUserFilter(accounts, eq(accounts.id, id)))
	return rows[0]
}

export async function createAccountRepo(data) {
	const rows = await insert(accounts, data)
	return strip(rows[0])
}

export async function updateAccountRepo(id, data) {
	const row = await updateById(accounts, id, data)
	return row && strip(row)
}

/** A conta tem lançamentos? (nesse caso não pode ser apagada, só arquivada) */
export async function isAccountInUseRepo(id) {
	const rows = await db.select({ id: transactions.id }).from(transactions)
		.where(await applyUserFilter(transactions, eq(transactions.accountId, id))).limit(1)
	return rows.length > 0
}

export async function deleteAccountRepo(id) {
	const rows = await db.delete(accounts).where(await applyUserFilter(accounts, eq(accounts.id, id))).returning(accountColumns)
	return rows[0]
}

