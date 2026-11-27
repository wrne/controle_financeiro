import { z } from 'zod'
import { uuid, isoDate, year, month, atLeastOneField } from '../../utils/validate.js'
import { signedCents } from '../transactions/transactions-schemas.js'

const description = z.string().trim().min(1).max(200)
// Observação: texto vazio remove.
const note = z.string().trim().max(500).nullable().transform((v) => (v ? v : null))
const dayOfMonth = z.number().int().min(1).max(31)
const yearNumber = z.number().int().min(2000).max(2100)
const monthNumber = z.number().int().min(1).max(12)

// Fim: os dois juntos (encerra depois desse mês) ou os dois null (sem prazo).
const endPair = (o) => (o.endYear === undefined) === (o.endMonth === undefined) && (o.endYear === null) === (o.endMonth === null)
const startPair = (o) => (o.startYear === undefined) === (o.startMonth === undefined)

// amountCents com sinal, como nos lançamentos: positivo aumenta o realizado da categoria (despesa ou receita).
export const createRecurringSchema = z.object({
	description,
	accountId: uuid,
	categoryId: uuid,
	amountCents: signedCents,
	dayOfMonth,
	startYear: yearNumber,
	startMonth: monthNumber,
	endYear: yearNumber.nullable().optional(),
	endMonth: monthNumber.nullable().optional(),
	note: note.optional()
}).refine(endPair, { message: 'endYear and endMonth go together', path: ['endMonth'] })

// Envie só os campos a alterar. O valor muda por PUT /recurring/:id/amount (reajuste).
export const updateRecurringSchema = z.object({
	description,
	accountId: uuid,
	categoryId: uuid,
	dayOfMonth,
	startYear: yearNumber,
	startMonth: monthNumber,
	endYear: yearNumber.nullable(),
	endMonth: monthNumber.nullable(),
	note
}).partial()
	.refine(atLeastOneField, 'at least one field is required')
	.refine(startPair, { message: 'startYear and startMonth go together', path: ['startMonth'] })
	.refine(endPair, { message: 'endYear and endMonth go together', path: ['endMonth'] })

// Reajuste: vale deste mês em diante (os seguintes seguem este valor; os anteriores não mudam).
export const recurringAmountSchema = z.object({
	fromYear: yearNumber,
	fromMonth: monthNumber,
	amountCents: signedCents
})

export const monthQuery = z.object({ year, month })

export const launchAllSchema = z.object({ year: yearNumber, month: monthNumber })

// Lançar a ocorrência do mês. date e amountCents são opcionais (padrão: os do recorrente).
// Valor diferente vale também para os meses seguintes, a não ser com onlyThisMonth.
export const launchSchema = z.object({
	year: yearNumber,
	month: monthNumber,
	date: isoDate.optional(),
	amountCents: signedCents.optional(),
	onlyThisMonth: z.boolean().optional()
})

export const skipSchema = z.object({
	year: yearNumber,
	month: monthNumber,
	skipped: z.boolean()
})
