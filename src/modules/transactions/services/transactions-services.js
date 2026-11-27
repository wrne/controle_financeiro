import { AppError } from '../../../utils/app-error.js'
import { assertReferences } from '../../../infra/repositories/ownership-repository.js'
import { ACCOUNT_TYPE } from '../../accounts/accounts-schemas.js'
import { normalizeDescription } from '../description-norm.js'
import { withSuggestions } from '../../categorization/services/categorization-services.js'
import {
	createTransactionWithRecurrence, setTransactionRecurrence, followTransactionChanges
} from '../../recurring/services/recurring-services.js'
import { cashMonthOfDate, reimbursementError, IMPORT_EDITABLE } from '../transaction-rules.js'
import {
	listTransactionsRepo, getTransactionByIdRepo, getTransactionsByIdsRepo, sumReimbursementsRepo,
	createTransactionRepo, updateTransactionRepo, categorizeRepo, deleteTransactionRepo
} from '../repositories/transactions-repository.js'

async function assertActiveCategory(categoryId) {
	const { category } = await assertReferences({ category: categoryId })
	if (category.archivedAt) throw new AppError(400, 'category is archived')
}

async function checkReimbursement(originalId, amountCents, excludeId = null) {
	const original = await getTransactionByIdRepo(originalId)
	const error = reimbursementError({
		original,
		amountCents,
		otherReimbursedCents: original ? await sumReimbursementsRepo(originalId, excludeId) : 0
	})
	if (error) throw new AppError(400, error)
	return original
}

/** Lista com a sugestão de categoria (histórico/regras) em cada pendente. */
export async function getAllTransactions(filters) {
	return withSuggestions(await listTransactionsRepo(filters))
}

export async function getTransaction(id) {
	const row = await getTransactionByIdRepo(id)
	if (!row) throw new AppError(404, 'transaction not found')
	return row
}

/**
 * Lançamento manual. Só em conta corrente: os do cartão vêm da importação da fatura.
 * Com recurrence, passa a repetir todo mês a partir deste (cria o recorrente junto).
 */
export async function createTransaction({ date, description, amountCents, accountId, categoryId = null, note = null, reimbursesId, recurrence }) {
	const { account } = await assertReferences({ account: accountId })
	if (account.type !== ACCOUNT_TYPE.CHECKING) throw new AppError(400, 'card transactions come from the invoice import')
	if (account.archivedAt) throw new AppError(400, 'account is archived')

	if (reimbursesId) {
		const original = await checkReimbursement(reimbursesId, amountCents)
		if (!original.categoryId) throw new AppError(400, 'categorize the reimbursed expense first')
		if (categoryId && categoryId !== original.categoryId) throw new AppError(400, 'a reimbursement uses the category of the expense')
		categoryId = original.categoryId
	} else if (categoryId) {
		await assertActiveCategory(categoryId)
	}

	const data = {
		accountId, date, description, descriptionNorm: normalizeDescription(description), amountCents, ...cashMonthOfDate(date),
		categoryId, categorySource: categoryId ? 'MANUAL' : null, note, reimbursesId: reimbursesId ?? null, source: 'MANUAL'
	}
	if (recurrence) {
		if (reimbursesId) throw new AppError(400, 'a reimbursement cannot repeat')
		if (!categoryId) throw new AppError(400, 'choose a category to repeat the transaction')
		return getTransactionByIdRepo(await createTransactionWithRecurrence(data, recurrence))
	}
	return createTransactionRepo(data)
}

/**
 * Atualiza o lançamento. recurrence: objeto passa a repetir (ou muda dia e fim); null para de repetir depois deste mês.
 * Num lançado de recorrente, descrição, categoria e observação novas valem também para os próximos meses.
 */
export async function updateTransaction(id, { ignored, recurrence, ...data }) {
	const current = await getTransaction(id)
	if (current.source === 'IMPORT' && recurrence !== undefined) throw new AppError(400, 'only manual transactions can repeat')
	if (!Object.keys(data).length && ignored === undefined) {
		await setTransactionRecurrence(current, recurrence)
		return getTransaction(id)
	}

	if (current.source === 'IMPORT') {
		const blocked = Object.keys(data).filter((k) => !IMPORT_EDITABLE.has(k))
		if (blocked.length) throw new AppError(400, `imported transactions only change category, note and ignored (got ${blocked.join(', ')})`)
	}

	if (data.categoryId !== undefined && data.categoryId !== current.categoryId) {
		if (current.reimbursesId) throw new AppError(400, 'a reimbursement uses the category of the expense')
		if (data.categoryId) await assertActiveCategory(data.categoryId)
	}

	if (data.amountCents !== undefined) {
		if (current.reimbursesId) {
			await checkReimbursement(current.reimbursesId, data.amountCents, id)
		} else if (current.reimbursedCents > 0 && data.amountCents < current.reimbursedCents) {
			throw new AppError(400, 'amount cannot be less than what was already reimbursed')
		}
	}

	if (data.date !== undefined) {
		Object.assign(data, cashMonthOfDate(data.date))
		// O lançado de um recorrente é a ocorrência daquele mês: a data pode mudar, o mês não.
		if (current.recurringId && (data.cashYear !== current.cashYear || data.cashMonth !== current.cashMonth)) {
			throw new AppError(400, 'a recurring transaction stays in its month')
		}
	}
	if (data.description !== undefined) data.descriptionNorm = normalizeDescription(data.description)
	if (ignored !== undefined) data.ignoredAt = ignored ? (current.ignoredAt ?? new Date()) : null
	// Escolher a categoria (mesmo a que o automático já tinha dado) conta como manual: confirma e ensina o histórico.
	if (data.categoryId !== undefined) data.categorySource = data.categoryId ? 'MANUAL' : null

	const updated = await updateTransactionRepo(id, data)
	if (updated.recurringId && recurrence !== null) {
		await followTransactionChanges(updated.recurringId, { description: data.description, categoryId: data.categoryId, note: data.note })
	}
	if (recurrence !== undefined) {
		await setTransactionRecurrence(updated, recurrence)
		return getTransaction(id)
	}
	return updated
}

/** Categoriza vários lançamentos de uma vez (null volta para pendente). Os reembolsos ligados acompanham. */
export async function categorizeTransactions({ ids, categoryId }) {
	const rows = await getTransactionsByIdsRepo(ids)
	if (rows.length !== ids.length) throw new AppError(400, 'transaction not found')
	if (rows.some((r) => r.reimbursesId)) throw new AppError(400, 'a reimbursement uses the category of the expense')
	if (categoryId) await assertActiveCategory(categoryId)

	return { updated: await categorizeRepo(ids, categoryId) }
}

export async function deleteTransaction(id) {
	const current = await getTransaction(id)
	if (current.source === 'IMPORT') throw new AppError(400, 'imported transactions are not deleted one by one; ignore it instead')
	if (current.reimbursedCents > 0) throw new AppError(409, 'transaction has reimbursements; delete them first')
	return deleteTransactionRepo(id)
}
