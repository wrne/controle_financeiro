import { z } from 'zod'
import { uuid, year, queryBoolean } from '../../utils/validate.js'

// Campos do formulário multipart (chegam como texto) junto com o arquivo "file".
export const previewImportSchema = z.object({
	accountId: uuid
})

export const importSchema = z.object({
	accountId: uuid,
	// true: apaga os importados desta fatura que não estão mais no arquivo (fatura aberta).
	removeMissing: queryBoolean.optional()
})

export const importFilters = z.object({
	accountId: uuid.optional(),
	periodId: uuid.optional(),
	year: year.optional()
})
