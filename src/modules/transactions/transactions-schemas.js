import { z } from 'zod'
import { uuid, isoDate, year, month, queryBoolean, atLeastOneField, MAX_CENTS } from '../../utils/validate.js'

// Valor com sinal, em centavos: positivo aumenta o realizado da categoria (gasto numa despesa, entrada numa
// receita); negativo abate (estorno, crédito, reembolso). Zero não é aceito.
export const signedCents = z.number().int('must be an integer amount in cents').min(-MAX_CENTS).max(MAX_CENTS)
	.refine((v) => v !== 0, 'amount cannot be zero')

const description = z.string().trim().min(1).max(200)

// Observação: texto vazio remove.
const note = z.string().trim().max(500).nullable().transform((v) => (v ? v : null))

// Recorrência (repetir todo mês): dia do mês (em mês curto, o último dia) e, opcional, o último mês (sem ele, sem prazo).
// Começa no mês do lançamento, com o valor dele. Só lançamento de conta corrente com categoria, fora reembolso.
const recurrence = z.object({
	dayOfMonth: z.number().int().min(1).max(31),
	endYear: z.number().int().min(2000).max(2100).nullable().optional(),
	endMonth: z.number().int().min(1).max(12).nullable().optional()
}).refine((r) => (r.endYear ?? null) === null ? (r.endMonth ?? null) === null : (r.endMonth ?? null) !== null, { message: 'endYear and endMonth go together', path: ['endMonth'] })

export const createTransactionSchema = z.object({
	date: isoDate,
	description,
	amountCents: signedCents,
	accountId: uuid,
	categoryId: uuid.nullable().optional(),
	note: note.optional(),
	// Reembolso da despesa informada: valor negativo, mesma categoria da despesa.
	reimbursesId: uuid.optional(),
	recurrence: recurrence.optional()
})

// Envie só os campos a alterar. Lançamento importado da fatura só muda categoryId, note e ignored.
// categoryId: null volta para pendente. ignored: true tira o lançamento de todos os totais.
export const updateTransactionSchema = z.object({
	date: isoDate,
	description,
	amountCents: signedCents,
	categoryId: uuid.nullable(),
	note,
	ignored: z.boolean(),
	// Objeto: passa a repetir todo mês a partir deste (ou muda dia e fim, se já repete). null: para de repetir depois deste mês.
	recurrence: recurrence.nullable()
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
