import { AppError } from '../../../utils/app-error.js'
import { uploadedFileName } from '../../../utils/upload.js'
import { assertReferences } from '../../../infra/repositories/ownership-repository.js'
import { ACCOUNT_TYPE } from '../../accounts/accounts-schemas.js'
import { invoiceDates } from '../../periods/period-dates.js'
import { cashMonthOfDate } from '../../transactions/transaction-rules.js'
import { isMonthClosedRepo } from '../../months/repositories/months-repository.js'
import { parseItauInvoice, InvoiceFormatError } from '../itau-invoice.js'
import { readFirstSheetRows } from '../xlsx-rows.js'
import { decideForKeys, autoCategorize } from '../../categorization/services/categorization-services.js'
import { summarizeDecisions } from '../../categorization/categorize-calc.js'
import { withHashes, planImport, summarizeLines, checkTotals, dueDateMatches } from '../import-plan.js'
import {
	findPeriodRepo, findExistingHashesRepo, getPeriodImportedRepo, executeImportRepo,
	listBatchesRepo, getBatchRepo, countBatchReimbursementsRepo, deleteBatchRepo, findPreviousInvoiceTotalRepo
} from '../repositories/imports-repository.js'

// Regime de caixa: a fatura pesa no mês do vencimento lido do arquivo; a data de cada compra é só informativa.

async function cardAccount(accountId) {
	const { account } = await assertReferences({ account: accountId })
	if (account.type !== ACCOUNT_TYPE.CARD) throw new AppError(400, 'invoices are imported into a credit card account')
	if (account.archivedAt) throw new AppError(400, 'account is archived')
	return account
}

async function readInvoice(file) {
	// Todo .xlsx é um zip: assinatura "PK\x03\x04".
	if (file.buffer.length < 4 || file.buffer.readUInt32LE(0) !== 0x04034b50) throw new AppError(400, 'the file is not a valid .xlsx spreadsheet')
	try {
		return parseItauInvoice(await readFirstSheetRows(file.buffer))
	} catch (error) {
		if (error instanceof InvoiceFormatError) throw new AppError(400, `not an Itaú invoice: ${error.message}`)
		throw error
	}
}

const lineView = (l) => ({
	date: l.date,
	description: l.description,
	descriptionNorm: l.descriptionNorm,
	amountCents: l.amountCents,
	kind: l.kind,
	installmentNumber: l.installmentNumber,
	installmentTotal: l.installmentTotal,
	cardLast4: l.cardLast4
})

/** Lê o arquivo e compara com o que já existe. Não grava nada. */
async function analyze(file, accountId) {
	const account = await cardAccount(accountId)
	const invoice = await readInvoice(file)
	const lines = withHashes(invoice.lines)
	const { cashYear, cashMonth } = cashMonthOfDate(invoice.dueDate)
	const expectedDueDate = invoiceDates(account, cashYear, cashMonth).dueDate

	const period = await findPeriodRepo(account.id, cashYear, cashMonth)
	const [existingHashes, periodRows, monthClosed, previousTotalCents] = await Promise.all([
		findExistingHashesRepo(account.id, lines.map((l) => l.dedupHash)),
		period ? getPeriodImportedRepo(period.id) : [],
		isMonthClosedRepo(cashYear, cashMonth),
		findPreviousInvoiceTotalRepo(account.id, cashYear, cashMonth)
	])
	const plan = planImport({ lines, existingHashes, periodRows })
	const totals = checkTotals({ ...invoice, previousTotalCents })
	return { account, invoice, lines, plan, period, cashYear, cashMonth, expectedDueDate, monthClosed, totals, previousTotalCents }
}

function summary(file, a) {
	const { invoice } = a
	return {
		accountId: a.account.id,
		fileName: uploadedFileName(file),
		cashYear: a.cashYear,
		cashMonth: a.cashMonth,
		dueDate: invoice.dueDate,
		expectedDueDate: a.expectedDueDate,
		dueDateMatches: dueDateMatches(invoice.dueDate, a.expectedDueDate),
		partial: invoice.partial,
		cardFinal: invoice.cardFinal,
		headerTotalCents: invoice.headerTotalCents,
		linesTotalCents: invoice.linesTotalCents,
		totalMatches: a.totals.totalStatus === null ? null : a.totals.totalStatus !== 'MISMATCH',
		totalStatus: a.totals.totalStatus,
		differenceCents: a.totals.differenceCents,
		carryOverCents: a.totals.carryOverCents,
		previousTotalCents: a.previousTotalCents,
		paymentCount: invoice.paymentCount,
		paymentCents: invoice.paymentCents,
		lines: summarizeLines(a.lines),
		periodId: a.period?.id ?? null,
		monthClosed: a.monthClosed,
		newCount: a.plan.toInsert.length,
		duplicateCount: a.plan.duplicates.length,
		newLines: a.plan.toInsert.map(lineView),
		missing: a.plan.missing.map((m) => ({
			id: m.id, date: m.date, description: m.description, amountCents: m.amountCents,
			categoryId: m.categoryId, hasReimbursements: m.reimbursementCount > 0
		}))
	}
}

/** Quantas linhas novas seriam classificadas sozinhas, quantas com sugestão e quantas sem nada. */
async function previewCategorization(lines) {
	const decisions = await decideForKeys(lines.map((l) => l.descriptionNorm))
	return summarizeDecisions(lines.map((l) => decisions.get(l.descriptionNorm)))
}

export async function previewImport(file, { accountId }) {
	const a = await analyze(file, accountId)
	return { ...summary(file, a), categorization: await previewCategorization(a.plan.toInsert) }
}

/**
 * Importa a fatura. Idempotente: linha já importada (mesmo hash) é pulada. Com removeMissing, apaga os
 * importados desta fatura que não estão mais no arquivo (fatura aberta: compra cancelada ou alterada).
 */
export async function importInvoice(file, { accountId, removeMissing = false }) {
	const a = await analyze(file, accountId)
	if (a.monthClosed) throw new AppError(409, 'month is closed; reopen it before importing')

	const removable = removeMissing ? a.plan.missing : []
	if (removable.some((m) => m.reimbursementCount > 0)) {
		throw new AppError(409, 'a transaction that left the invoice has reimbursements; delete them first')
	}

	const base = summary(file, a)
	if (!a.plan.toInsert.length && !removable.length) {
		return { ...base, batch: null, insertedCount: 0, removedCount: 0, categorization: { auto: 0, suggested: 0, none: 0, applied: 0 } }
	}

	const result = await executeImportRepo({
		account: a.account,
		cashYear: a.cashYear,
		cashMonth: a.cashMonth,
		batch: {
			fileName: base.fileName,
			dueDate: a.invoice.dueDate,
			partial: a.invoice.partial,
			headerTotalCents: a.invoice.headerTotalCents,
			linesTotalCents: a.invoice.linesTotalCents,
			duplicateCount: a.plan.duplicates.length
		},
		lines: a.plan.toInsert,
		removeIds: removable.map((m) => m.id)
	})
	// Linhas novas entram pendentes; as conhecidas (histórico ou regra AUTO) são classificadas na hora.
	const categorization = await autoCategorize({ importBatchId: result.batchId })
	return {
		...base,
		categorization,
		periodId: result.period.id,
		batch: await getBatchRepo(result.batchId),
		insertedCount: result.insertedCount,
		removedCount: result.removedCount
	}
}

export async function getImports(filters) {
	return listBatchesRepo(filters)
}

export async function getImport(id) {
	const batch = await getBatchRepo(id)
	if (!batch) throw new AppError(404, 'import not found')
	return batch
}

/**
 * Desfaz uma importação: apaga os lançamentos que ela criou (com as categorias dadas a eles).
 * Só a importação mais recente da fatura, para não deixar a fatura num estado intermediário.
 */
export async function undoImport(id) {
	const batch = await getImport(id)
	if (await isMonthClosedRepo(batch.cashYear, batch.cashMonth)) throw new AppError(409, 'month is closed; reopen it before undoing the import')

	const [latest] = await listBatchesRepo({ periodId: batch.periodId })
	if (latest.id !== batch.id) throw new AppError(409, 'undo the newer import of this invoice first')
	if (await countBatchReimbursementsRepo(id)) throw new AppError(409, 'an imported transaction has reimbursements; delete them first')

	return { ...batch, deletedCount: await deleteBatchRepo(id) }
}
