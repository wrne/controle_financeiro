import { z } from 'zod'
import { year, month } from '../../utils/validate.js'

export const monthParams = z.object({ year, month })

// closed: true fecha o mês (o Resultado passa a usar o realizado); false reabre.
export const setMonthSchema = z.object({
	closed: z.boolean()
})
