import { z } from 'zod'
import { uuid, year } from '../../utils/validate.js'

export const periodFilters = z.object({
	accountId: uuid.optional(),
	year: year.optional()
})
