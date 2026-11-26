import { z } from 'zod'
import { uuid, year, month, atLeastOneField } from '../../utils/validate.js'
import { MATCH_TYPES, RULE_MODES } from './categorize-calc.js'

const pattern = z.string().trim().min(1).max(200)

export const createRuleSchema = z.object({
	matchType: z.enum(MATCH_TYPES),
	pattern,
	categoryId: uuid,
	mode: z.enum(RULE_MODES)
})

export const updateRuleSchema = z.object({
	matchType: z.enum(MATCH_TYPES).optional(),
	pattern: pattern.optional(),
	categoryId: uuid.optional(),
	mode: z.enum(RULE_MODES).optional()
}).refine(atLeastOneField, { message: 'send at least one field' })

// Classificar pelo histórico os pendentes de um mês de caixa (ou do ano inteiro, sem month).
export const autoCategorizeSchema = z.object({
	year,
	month: month.optional()
})
