// Regras do lançamento (funções puras).

/** Mês de caixa de um lançamento da conta corrente: o mês da própria data (YYYY-MM-DD). */
export function cashMonthOfDate(iso) {
	return { cashYear: Number(iso.slice(0, 4)), cashMonth: Number(iso.slice(5, 7)) }
}

/**
 * Confere um reembolso. O reembolso abate a categoria da despesa reembolsada, no mês de caixa em que entra.
 * @param {{ original: { amountCents: number, reimbursesId: string|null } | undefined,
 *   amountCents: number, otherReimbursedCents: number }} input
 *   otherReimbursedCents: soma (positiva) dos outros reembolsos já ligados à mesma despesa
 * @returns {string|null} mensagem de erro, ou null se estiver tudo certo
 */
export function reimbursementError({ original, amountCents, otherReimbursedCents }) {
	if (!original) return 'reimbursed transaction not found'
	if (original.reimbursesId) return 'a reimbursement cannot be reimbursed'
	if (original.amountCents <= 0) return 'only an expense (positive amount) can be reimbursed'
	if (amountCents >= 0) return 'a reimbursement must have a negative amount'
	if (-amountCents + otherReimbursedCents > original.amountCents) return 'reimbursements exceed the expense amount'
	return null
}

/** Campos que podem mudar num lançamento importado da fatura (o resto vem do arquivo). */
export const IMPORT_EDITABLE = new Set(['categoryId', 'note', 'ignored'])
