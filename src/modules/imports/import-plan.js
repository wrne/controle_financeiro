// Plano da importação: hash de deduplicação de cada linha e comparação com o que já foi importado. Funções puras.
//
// Hash = data + descrição (minúsculas, sem acento, espaços colapsados) + valor + parcela + final do cartão
// + ocorrência. A ocorrência numera linhas idênticas no mesmo arquivo (duas compras iguais no mesmo dia não
// viram uma só); reimportar o mesmo arquivo gera os mesmos hashes. A descrição do hash não usa a normalização
// completa (cidades etc.) de propósito: assim a lista de cidades pode mudar sem duplicar o que já foi importado.

import { createHash } from 'node:crypto'
import { basicText, normalizeDescription } from '../transactions/description-norm.js'

/** @param {object[]} lines linhas lidas da fatura (parseItauInvoice) */
export function withHashes(lines) {
	const seen = new Map()
	return lines.map((line) => {
		const base = [
			line.date,
			basicText(line.description),
			line.amountCents,
			line.installmentTotal ? `${line.installmentNumber}/${line.installmentTotal}` : '',
			line.cardLast4 ?? ''
		].join('|')
		const occurrence = (seen.get(base) ?? 0) + 1
		seen.set(base, occurrence)
		return {
			...line,
			descriptionNorm: normalizeDescription(line.description),
			dedupHash: createHash('sha256').update(`${base}|${occurrence}`).digest('hex')
		}
	})
}

/**
 * @param {{ lines: object[],                     linhas com hash (withHashes)
 *   existingHashes: Set<string>,                hashes já gravados na conta (qualquer fatura)
 *   periodRows: { id: string, dedupHash: string }[] }} input   importados desta fatura
 * @returns {{ toInsert: object[], duplicates: object[], missing: object[] }}
 *   missing = importados desta fatura que não estão mais no arquivo (compra cancelada ou alterada numa fatura aberta)
 */
export function planImport({ lines, existingHashes, periodRows }) {
	const toInsert = []
	const duplicates = []
	for (const line of lines) (existingHashes.has(line.dedupHash) ? duplicates : toInsert).push(line)

	const fileHashes = new Set(lines.map((l) => l.dedupHash))
	const missing = periodRows.filter((row) => !fileHashes.has(row.dedupHash))
	return { toInsert, duplicates, missing }
}

/** Resumo para a tela de conferência. */
export function summarizeLines(lines) {
	const count = (kind) => lines.filter((l) => l.kind === kind).length
	return {
		count: lines.length,
		purchases: count('PURCHASE'),
		credits: count('CREDIT'),
		fees: count('FEE'),
		installments: lines.filter((l) => l.installmentTotal).length,
		cards: [...new Set(lines.map((l) => l.cardLast4).filter(Boolean))].sort()
	}
}

/**
 * Conferência do total. O cabeçalho do Itaú = soma das linhas (sem o pagamento anterior) + saldo que ficou da
 * fatura anterior, quando ela não foi paga inteira. Esse saldo não é despesa nova (as compras já pesaram no
 * mês da fatura anterior), por isso não vira lançamento: só explica a diferença.
 * @param {{ headerTotalCents: number|null, linesTotalCents: number, paymentCents: number,
 *   previousTotalCents: number|null }} input previousTotalCents = total da fatura anterior (fechada) já importada
 * @returns {{ totalStatus: 'MATCH'|'CARRY'|'MISMATCH'|null, differenceCents: number|null, carryOverCents: number|null }}
 *   CARRY: a diferença é exatamente o saldo da fatura anterior (total anterior − pagamento)
 */
export function checkTotals({ headerTotalCents, linesTotalCents, paymentCents, previousTotalCents }) {
	if (headerTotalCents === null) return { totalStatus: null, differenceCents: null, carryOverCents: null }
	const differenceCents = headerTotalCents - linesTotalCents
	if (differenceCents === 0) return { totalStatus: 'MATCH', differenceCents, carryOverCents: 0 }
	const carryOverCents = previousTotalCents === null ? null : previousTotalCents + paymentCents
	return {
		totalStatus: carryOverCents !== null && carryOverCents > 0 && carryOverCents === differenceCents ? 'CARRY' : 'MISMATCH',
		differenceCents,
		carryOverCents
	}
}

/**
 * O vencimento do arquivo confere com os dias da conta? O banco adia o vencimento que cai em fim de semana ou
 * feriado para o próximo dia útil, então vale de 0 a 4 dias depois do calculado.
 */
export function dueDateMatches(fileDueDate, expectedDueDate) {
	const days = (Date.parse(`${fileDueDate}T00:00:00Z`) - Date.parse(`${expectedDueDate}T00:00:00Z`)) / 86400000
	return days >= 0 && days <= 4
}
