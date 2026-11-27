import { AppError } from '../../../utils/app-error.js'
import { todayIso } from '../../../utils/date-utils.js'
import { assertReferences } from '../../../infra/repositories/ownership-repository.js'
import { ACCOUNT_TYPE } from '../../accounts/accounts-schemas.js'
import { normalizeDescription } from '../../transactions/description-norm.js'
import { cashMonthOfDate } from '../../transactions/transaction-rules.js'
import { getTransactionByIdRepo } from '../../transactions/repositories/transactions-repository.js'
import { isMonthClosedRepo } from '../../months/repositories/months-repository.js'
import { amountFor, buildOccurrences, isActiveIn, isDateInMonth, monthIndex, OCCURRENCE_STATUS } from '../recurring-calc.js'
import {
	listRecurringRepo, getRecurringRepo, listVersionsRepo, createRecurringRepo, updateRecurringRepo, deleteRecurringRepo,
	setAmountFromRepo, listSkipsRepo, setSkipRepo, listLaunchedRepo, launchRepo, createRecurringFromTransactionRepo
} from '../repositories/recurring-repository.js'

async function assertCheckingAccount(accountId) {
	const { account } = await assertReferences({ account: accountId })
	if (account.type !== ACCOUNT_TYPE.CHECKING) throw new AppError(400, 'recurring transactions are only for checking accounts (card ones come from the invoice)')
	if (account.archivedAt) throw new AppError(400, 'account is archived')
}

async function assertActiveCategory(categoryId) {
	const { category } = await assertReferences({ category: categoryId })
	if (category.archivedAt) throw new AppError(400, 'category is archived')
}

async function assertMonthOpen(year, month) {
	if (await isMonthClosedRepo(year, month)) throw new AppError(409, 'month is closed; reopen it first')
}

function assertPeriod({ startYear, startMonth, endYear, endMonth }) {
	if (endYear != null && monthIndex(endYear, endMonth) < monthIndex(startYear, startMonth)) {
		throw new AppError(400, 'end month must not be before the start month')
	}
}

function currentMonth() {
	const iso = todayIso()
	return { year: Number(iso.slice(0, 4)), month: Number(iso.slice(5, 7)) }
}

/** Recorrente com o histórico de valores e o valor do mês atual. */
function withAmounts(recurring, versions, now = currentMonth()) {
	const own = versions.filter((v) => v.recurringId === recurring.id)
		.map(({ fromYear, fromMonth, amountCents }) => ({ fromYear, fromMonth, amountCents }))
	return { ...recurring, amounts: own, currentAmountCents: amountFor(own, now.year, now.month) }
}

export async function getAllRecurring() {
	const [rows, versions] = await Promise.all([listRecurringRepo(), listVersionsRepo()])
	const now = currentMonth()
	return rows.map((r) => withAmounts(r, versions, now))
}

export async function getRecurring(id) {
	const row = await getRecurringRepo(id)
	if (!row) throw new AppError(404, 'recurring transaction not found')
	return withAmounts(row, await listVersionsRepo(id))
}

export async function createRecurring(data) {
	await assertCheckingAccount(data.accountId)
	await assertActiveCategory(data.categoryId)
	assertPeriod(data)
	const row = await createRecurringRepo({ endYear: null, endMonth: null, note: null, ...data })
	return getRecurring(row.id)
}

/** Altera dados do recorrente (o valor muda por reajuste). Vale para os próximos lançamentos; os já lançados ficam. */
export async function updateRecurring(id, data) {
	const current = await getRecurring(id)
	if (data.accountId !== undefined && data.accountId !== current.accountId) await assertCheckingAccount(data.accountId)
	if (data.categoryId !== undefined && data.categoryId !== current.categoryId) await assertActiveCategory(data.categoryId)
	assertPeriod({ ...current, ...data })
	await updateRecurringRepo(id, data)
	return getRecurring(id)
}

/** Só exclui o que nunca foi lançado; o que já tem lançamentos é encerrado (mês de fim). */
export async function deleteRecurring(id) {
	const current = await getRecurring(id)
	if (current.launchedCount > 0) throw new AppError(409, 'recurring transaction has launched transactions; set an end month instead')
	return deleteRecurringRepo(id)
}

/** Reajuste: o valor vale do mês informado em diante (os meses seguintes seguem este valor; os anteriores não mudam). */
export async function setRecurringAmount(id, { fromYear, fromMonth, amountCents }) {
	await getRecurring(id)
	await setAmountFromRepo(id, fromYear, fromMonth, amountCents)
	return getRecurring(id)
}

/** Ocorrências do mês de caixa: a lançar, lançadas e puladas. */
export async function getOccurrences({ year, month }) {
	const [recurrings, versions, skips, launched] = await Promise.all([
		listRecurringRepo(), listVersionsRepo(), listSkipsRepo(year, month), listLaunchedRepo(year, month)
	])
	return buildOccurrences({ recurrings, versions, skips, launched, year, month })
}

async function occurrenceOf(id, year, month) {
	const recurring = await getRecurringRepo(id)
	if (!recurring) throw new AppError(404, 'recurring transaction not found')
	const [versions, skips, launched] = await Promise.all([listVersionsRepo(id), listSkipsRepo(year, month), listLaunchedRepo(year, month)])
	const [occurrence] = buildOccurrences({ recurrings: [recurring], versions, skips, launched, year, month })
	if (!occurrence) throw new AppError(400, 'recurring transaction is not active in this month')
	return { recurring, occurrence }
}

/**
 * Lança a ocorrência do mês. date e amountCents são opcionais (padrão: os do recorrente). Um valor diferente vale
 * também para os meses seguintes (reajuste a partir deste mês), a não ser com onlyThisMonth.
 * Lançar um mês pulado desfaz o pulo.
 */
export async function launchRecurring(id, { year, month, date, amountCents, onlyThisMonth = false }) {
	await assertMonthOpen(year, month)
	const { recurring, occurrence } = await occurrenceOf(id, year, month)
	if (occurrence.status === OCCURRENCE_STATUS.LAUNCHED) throw new AppError(409, 'already launched in this month')
	if (!isActiveIn(recurring, year, month)) throw new AppError(400, 'recurring transaction is not active in this month')

	const finalDate = date ?? occurrence.date
	if (!isDateInMonth(finalDate, year, month)) throw new AppError(400, 'date must be in the month being launched')
	const finalAmount = amountCents ?? occurrence.amountCents

	await assertCheckingAccount(recurring.accountId)
	await assertActiveCategory(recurring.categoryId)

	const changesAmount = finalAmount !== occurrence.amountCents && !onlyThisMonth
	const txId = await launchRepo({
		accountId: recurring.accountId,
		date: finalDate,
		description: recurring.description,
		descriptionNorm: normalizeDescription(recurring.description),
		amountCents: finalAmount,
		...cashMonthOfDate(finalDate),
		categoryId: recurring.categoryId,
		categorySource: 'MANUAL',
		note: recurring.note,
		source: 'MANUAL',
		recurringId: id
	}, changesAmount ? { fromYear: year, fromMonth: month, amountCents: finalAmount } : null)

	if (occurrence.status === OCCURRENCE_STATUS.SKIPPED) await setSkipRepo(id, year, month, false)
	return { transaction: await getTransactionByIdRepo(txId), amountChanged: changesAmount }
}

/** Lança todas as ocorrências a lançar do mês, com data e valor padrão. As que falharem voltam com o motivo. */
export async function launchAllRecurring({ year, month }) {
	await assertMonthOpen(year, month)
	const pending = (await getOccurrences({ year, month })).filter((o) => o.status === OCCURRENCE_STATUS.PENDING)
	const failed = []
	let launched = 0
	for (const o of pending) {
		try {
			await launchRecurring(o.recurringId, { year, month })
			launched += 1
		} catch (error) {
			if (!(error instanceof AppError)) throw error
			failed.push({ recurringId: o.recurringId, description: o.description, error: error.message })
		}
	}
	return { launched, failed }
}

/** Pula (ou volta a prever) a ocorrência do mês. Mês já lançado não se pula: exclua o lançamento antes. */
export async function setRecurringSkip(id, { year, month, skipped }) {
	await assertMonthOpen(year, month)
	const { occurrence } = await occurrenceOf(id, year, month)
	if (occurrence.status === OCCURRENCE_STATUS.LAUNCHED) throw new AppError(409, 'already launched in this month; delete the transaction first')
	await setSkipRepo(id, year, month, skipped)
	return { recurringId: id, year, month, skipped }
}

// --- Recorrência a partir do lançamento (a tela cadastra a recorrência no próprio lançamento) ---

/** Dados do recorrente que nasce de um lançamento: começa no mês de caixa dele, com a descrição, a categoria e a observação. */
function recurringFromTransaction(tx, recurrence) {
	const data = {
		accountId: tx.accountId,
		categoryId: tx.categoryId,
		description: tx.description,
		note: tx.note ?? null,
		dayOfMonth: recurrence.dayOfMonth,
		startYear: tx.cashYear,
		startMonth: tx.cashMonth,
		endYear: recurrence.endYear ?? null,
		endMonth: recurrence.endMonth ?? null
	}
	assertPeriod(data)
	return data
}

/** Confere se o lançamento pode repetir: conta corrente, com categoria, sem ser reembolso nem importado. */
export async function assertCanRepeat(tx) {
	if (tx.source !== 'MANUAL') throw new AppError(400, 'only manual transactions can repeat')
	if (tx.reimbursesId) throw new AppError(400, 'a reimbursement cannot repeat')
	if (!tx.categoryId) throw new AppError(400, 'choose a category to repeat the transaction')
	await assertCheckingAccount(tx.accountId)
	await assertActiveCategory(tx.categoryId)
}

/** Cria o lançamento já ligado a um recorrente novo (mesma transação). Devolve o id do lançamento. */
export async function createTransactionWithRecurrence(transaction, recurrence) {
	const data = recurringFromTransaction(transaction, recurrence)
	const { transactionId } = await createRecurringFromTransactionRepo(data, transaction.amountCents, { transaction })
	return transactionId
}

/**
 * Recorrência de um lançamento existente:
 * - objeto, sem recorrente: passa a repetir a partir do mês dele;
 * - objeto, com recorrente: muda o dia e o fim (vale para os próximos);
 * - null, com recorrente: para de repetir depois do mês dele.
 */
export async function setTransactionRecurrence(tx, recurrence) {
	if (recurrence === null) {
		if (!tx.recurringId) return
		const recurring = await getRecurringRepo(tx.recurringId)
		const data = { endYear: tx.cashYear, endMonth: tx.cashMonth }
		assertPeriod({ ...recurring, ...data })
		await updateRecurringRepo(tx.recurringId, data)
		return
	}
	if (tx.recurringId) {
		const recurring = await getRecurringRepo(tx.recurringId)
		const data = { dayOfMonth: recurrence.dayOfMonth, endYear: recurrence.endYear ?? null, endMonth: recurrence.endMonth ?? null }
		assertPeriod({ ...recurring, ...data })
		await updateRecurringRepo(tx.recurringId, data)
		return
	}
	await assertCanRepeat(tx)
	await createRecurringFromTransactionRepo(recurringFromTransaction(tx, recurrence), tx.amountCents, { transactionId: tx.id })
}

/** O lançado mudou descrição ou categoria: os próximos lançamentos seguem (o recorrente acompanha). */
export async function followTransactionChanges(recurringId, { description, categoryId, note }) {
	const data = {}
	if (description !== undefined) data.description = description
	if (categoryId) data.categoryId = categoryId
	if (note !== undefined) data.note = note
	if (Object.keys(data).length) await updateRecurringRepo(recurringId, data)
}

/**
 * "Parar de repetir" a partir de um mês (a ocorrência deste mês e as seguintes deixam de aparecer).
 * Sem nenhum lançamento antes desse mês, o recorrente é excluído; senão, encerra no mês anterior.
 */
export async function stopRecurring(id, { year, month }) {
	const recurring = await getRecurring(id)
	const prev = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 }
	if (monthIndex(prev.year, prev.month) >= monthIndex(recurring.startYear, recurring.startMonth)) {
		await updateRecurringRepo(id, { endYear: prev.year, endMonth: prev.month })
		return { recurringId: id, deleted: false, endYear: prev.year, endMonth: prev.month }
	}
	if (recurring.launchedCount > 0) throw new AppError(409, 'recurring transaction has launched transactions; delete them first')
	await deleteRecurringRepo(id)
	return { recurringId: id, deleted: true }
}
