// Converte uma aba de um xlsx (a primeira, ou a de nome informado) em linhas de valores simples (texto, número, Date ou null).

import ExcelJS from 'exceljs'
import { InvoiceFormatError } from './itau-invoice.js'

function plain(value) {
	if (value === null || value === undefined) return null
	if (typeof value === 'string' || typeof value === 'number' || value instanceof Date) return value
	if (typeof value === 'boolean') return String(value)
	if (Array.isArray(value.richText)) return value.richText.map((p) => p.text).join('')
	if ('result' in value) return plain(value.result) // fórmula: usa o valor calculado
	if ('text' in value) return plain(value.text) // hyperlink
	return null
}

/**
 * @param {Buffer} buffer conteúdo do arquivo .xlsx
 * @param {string} [sheetName] nome da aba (padrão: a primeira)
 */
export async function readFirstSheetRows(buffer, sheetName) {
	const workbook = new ExcelJS.Workbook()
	try {
		await workbook.xlsx.load(buffer)
	} catch {
		throw new InvoiceFormatError('could not read the file as an .xlsx spreadsheet')
	}
	const sheet = sheetName ? workbook.getWorksheet(sheetName) : workbook.worksheets[0]
	if (!sheet) throw new InvoiceFormatError(sheetName ? `sheet "${sheetName}" not found` : 'the spreadsheet has no sheets')

	const rows = []
	sheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
		const values = []
		row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
			values[colNumber - 1] = plain(cell.value)
		})
		rows[rowNumber - 1] = values
	})
	return Array.from(rows, (r) => r ?? [])
}
