import { z } from 'zod'
import { uuid, isoDate, year, month, queryBoolean, atLeastOneField, MAX_CENTS } from '../../utils/validate.js'

// Valor com sinal, em centavos: positivo aumenta o realizado da categoria (gasto numa despesa, entrada numa
// receita); negativo abate (estorno, crédito, reembolso). Zero não é aceito.
const signedCents = z.number().int('must be an integer amount in cents').min(-MAX_CENTS).max(MAX_CENTS)
	.refine((v) => v !== 0, 'amount cannot be zero')

const description = z.string().trim().min(1).max(200)

// Observação: texto vazio remove.
const note = z.string().trim().max(500).nullable().transform((v) => (v ? v : null))

export const createTransactionSchema = z.object({
	date: isoDate,
	description,
	amountCents: signedCents,
	accountId: uuid,
	categoryId: uuid.nullable().optional(),
	note: note.optional(),
	// Reembolso da despesa informada: valor negativo, mesma categoria da despesa.
	reimbursesId: uuid.optional()
})

// Envie só os campos a alterar. Lançamento importado da fatura só muda categoryId, note e ignored.
// categoryId: null volta para pendente. ignored: true tira o lançamento de todos os totais.
export const updateTransactionSchema = z.object({
	date: isoDate,
	description,
	amountCents: signedCents,
	categoryId: uuid.nullable(),
	note,
	ignored: z.boolean()
}).partial().refine(atLeastOneField, 'at least one field is required')

export const categorizeSchema = z.object({
	ids: z.array(uuid).min(1).max(500).refine((ids) => new Set(ids).size === ids.length, 'ids must be unique'),
	categoryId: uuid.nullable()
})

export const transactionFilters = z.object({
	year: year.optional(),
	month: month.optional(),
	accountId: uuid.optional(),
	categoryId: uuid.optional(),
	periodId: uuid.optional(),
	pending: queryBoolean.optional(),
	ignored: queryBoolean.optional(),
	auto: queryBoolean.optional(),
	limit: z.coerce.number().int().min(1).max(1000).default(500),
	offset: z.coerce.number().int().min(0).default(0)
}).refine((f) => f.month === undefined || f.year !== undefined, { message: 'month requires year', path: ['month'] })
