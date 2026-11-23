import { z } from 'zod'
import { atLeastOneField, queryBoolean } from '../../utils/validate.js'

// Tipos de conta: 1 = conta corrente, 2 = cartão de crédito
export const ACCOUNT_TYPE = { CHECKING: 1, CARD: 2 }

const name = z.string().trim().min(1).max(40)
const day = z.number().int().min(1).max(31)

// Cartão: dia de fechamento e de vencimento (fixos no mês, diferentes entre si). Conta corrente: sem dias.
export const daysMatchType = (a) => a.type === ACCOUNT_TYPE.CARD
	? a.closingDay != null && a.dueDay != null && a.closingDay !== a.dueDay
	: a.closingDay == null && a.dueDay == null
const daysMatchTypeMsg = { message: 'card accounts need different closingDay and dueDay; checking accounts have none', path: ['closingDay'] }

export const createAccountSchema = z.object({
	name,
	type: z.number().int().min(1).max(2).default(ACCOUNT_TYPE.CHECKING),
	closingDay: day.nullable().optional(),
	dueDay: day.nullable().optional()
}).refine(daysMatchType, daysMatchTypeMsg)

// O tipo não muda depois de criada (os lançamentos dependem dele). archived: true esconde das escolhas.
export const updateAccountSchema = z.object({
	name,
	closingDay: day,
	dueDay: day,
	archived: z.boolean()
}).partial().refine(atLeastOneField, 'at least one field is required')

export const accountFilters = z.object({
	includeArchived: queryBoolean.optional()
})


