// Leitura da fatura do cartão Itaú (xlsx exportado do internet banking). Função pura sobre a planilha já
// convertida em linhas de valores simples (ver xlsx-rows.js).
//
// O cabeçalho do arquivo traz nome, agência e conta: são ignorados (nunca saem daqui). Usa só: "Valor (parcial)"
// ou "Valor total", "Vencimento", o final do cartão do título e a tabela de lançamentos (Data, Lançamento,
// Parcelamento, Valor, Número do cartão), localizados pelo texto dos títulos e não por célula fixa.

import { basicText } from '../transactions/description-norm.js'

const MAX_ROWS = 5000

export class InvoiceFormatError extends Error {}

/** Data do Excel (número serial ou Date) → "YYYY-MM-DD". */
export function excelDateToIso(value) {
	if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10)
	if (typeof value === 'number' && Number.isFinite(value) && value > 20000 && value < 80000) {
		// Serial do Excel: dias desde 30/12/1899 (já considera o falso 29/02/1900).
		return new Date(Date.UTC(1899, 11, 30) + Math.round(value) * 86400000).toISOString().slice(0, 10)
	}
	if (typeof value === 'string') {
		const br = value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
		if (br) return `${br[3]}-${br[2]}-${br[1]}`
	}
	return null
}

/** Valor em reais (número ou texto "1.234,56") → centavos inteiros. */
export function toCents(value) {
	if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value * 100)
	if (typeof value === 'string') {
		const clean = value.replace(/R\$|\s/g, '')
		if (/^-?[\d.]*,\d{1,2}$/.test(clean)) return Math.round(Number(clean.replace(/\./g, '').replace(',', '.')) * 100)
		if (/^-?\d+(\.\d{1,2})?$/.test(clean)) return Math.round(Number(clean) * 100)
	}
	return null
}

function text(value) {
	return typeof value === 'string' ? value.trim() : ''
}

function key(value) {
	return basicText(text(value))
}

/** Tipo da linha: PAYMENT (pagamento da fatura anterior: ignorado), CREDIT (negativo), FEE (tarifa) ou PURCHASE. */
export function lineKind(description, amountCents) {
	const k = basicText(description)
	if (/^pagamento\b/.test(k)) return 'PAYMENT'
	if (amountCents < 0) return 'CREDIT'
	if (/^(mensalidade - plano|itau avisa|anuidade|tarifa|iof|juros|encargos|multa)/.test(k)) return 'FEE'
	return 'PURCHASE'
}

/** "Parcela 2 de 12" → { installmentNumber: 2, installmentTotal: 12 }. */
export function parseInstallment(value) {
	const m = key(value).match(/^parcela (\d{1,3}) de (\d{1,3})$/)
	if (!m) return { installmentNumber: null, installmentTotal: null }
	const n = Number(m[1])
	const total = Number(m[2])
	if (n < 1 || n > total) return { installmentNumber: null, installmentTotal: null }
	return { installmentNumber: n, installmentTotal: total }
}

/** Valor logo abaixo do título (mesma coluna), como no cabeçalho do Itaú. */
function valueBelow(rows, r, c) {
	for (let i = r + 1; i <= Math.min(r + 2, rows.length - 1); i++) {
		const v = rows[i]?.[c]
		if (v !== null && v !== undefined && v !== '') return v
	}
	return null
}

/**
 * @param {Array<Array<string|number|Date|null>>} rows linhas da planilha (índices a partir de 0)
 * @returns {{ dueDate: string, partial: boolean, headerTotalCents: number|null, cardFinal: string|null,
 *   lines: object[], paymentCount: number, paymentCents: number, linesTotalCents: number, totalMatches: boolean|null }}
 *   paymentCents: soma (negativa) do pagamento da fatura anterior, usada na conferência do saldo anterior
 */
export function parseItauInvoice(rows) {
	if (rows.length > MAX_ROWS) throw new InvoiceFormatError('the file has too many rows for an invoice')

	let dueDate = null
	let headerTotalCents = null
	let partial = false
	let cardFinal = null
	let table = null

	for (let r = 0; r < rows.length && !table; r++) {
		const row = rows[r] ?? []
		const keys = row.map(key)
		const col = (name) => keys.indexOf(name)

		if (col('data') >= 0 && col('lancamento') >= 0 && col('valor') >= 0) {
			table = {
				header: r,
				date: col('data'),
				description: col('lancamento'),
				installment: col('parcelamento'),
				amount: col('valor'),
				card: keys.findIndex((k) => k.startsWith('numero do cartao'))
			}
			break
		}
		keys.forEach((k, c) => {
			if (k === 'vencimento') dueDate = excelDateToIso(valueBelow(rows, r, c))
			else if (/^valor( total| \(parcial\)| da fatura)?$/.test(k) && headerTotalCents === null) {
				headerTotalCents = toCents(valueBelow(rows, r, c))
				partial = k.includes('parcial')
			} else if (!cardFinal) {
				const m = k.match(/final (\d{4})\b/)
				if (m) cardFinal = m[1]
			}
		})
	}

	if (!table) throw new InvoiceFormatError('transactions table not found (expected the columns Data, Lançamento and Valor)')
	if (!dueDate) throw new InvoiceFormatError('due date (Vencimento) not found in the invoice header')

	const lines = []
	let paymentCount = 0
	let paymentCents = 0
	for (let r = table.header + 1; r < rows.length; r++) {
		const row = rows[r] ?? []
		const date = excelDateToIso(row[table.date])
		const description = text(row[table.description])
		const amountCents = toCents(row[table.amount])
		// A tabela termina na primeira linha que não é lançamento (rodapé "Importante saber" etc.).
		if (!date || !description || amountCents === null) {
			if (row.some((v) => v !== null && v !== undefined && v !== '')) break
			continue
		}
		if (amountCents === 0) continue

		const kind = lineKind(description, amountCents)
		if (kind === 'PAYMENT') {
			paymentCount += 1
			paymentCents += amountCents
			continue
		}
		const card = table.card >= 0 ? text(row[table.card]).match(/(\d{4})\s*$/) : null
		lines.push({
			row: r + 1,
			date,
			description: description.replace(/\s+/g, ' ').slice(0, 200),
			amountCents,
			kind,
			...parseInstallment(table.installment >= 0 ? row[table.installment] : null),
			cardLast4: card ? card[1] : null
		})
	}

	if (!lines.length) throw new InvoiceFormatError('no transactions found in the invoice')

	const linesTotalCents = lines.reduce((acc, l) => acc + l.amountCents, 0)
	return {
		dueDate,
		partial,
		headerTotalCents,
		cardFinal,
		lines,
		paymentCount,
		paymentCents,
		linesTotalCents,
		totalMatches: headerTotalCents === null ? null : headerTotalCents === linesTotalCents
	}
}
