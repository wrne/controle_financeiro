// Mensagens da API (em inglês, para quem integra) traduzidas para a tela.

const KNOWN = [
	[/^category is in use/, 'A categoria tem orçado ou lançamentos. Arquive em vez de excluir.'],
	[/^group has categories/, 'O grupo tem categorias. Mova ou exclua as categorias, ou arquive o grupo.'],
	[/^Duplicate record/, 'Já existe um item com esse nome aqui.'],
	[/^category is archived/, 'A categoria está arquivada. Desarquive para editar o orçado.'],
	[/^group is archived/, 'O grupo está arquivado.'],
	[/^(category|group) not found/, 'Não encontrado. Talvez já tenha sido excluído; recarregue a página.'],
	[/^RECEITA groups have no resultClass/, 'Grupo de receita não tem classificação.'],
	[/^DESPESA groups require a resultClass/, 'Escolha a classificação do grupo de despesa.'],
	[/^account has transactions/, 'A conta tem lançamentos. Arquive em vez de excluir.'],
	[/^account is archived/, 'A conta está arquivada.'],
	[/card accounts need/, 'Cartão precisa de dia de fechamento e de vencimento, diferentes entre si.'],
	[/^closingDay and dueDay must be different/, 'O dia de fechamento e o de vencimento precisam ser diferentes.'],
	[/^only card accounts have/, 'Só cartão de crédito tem dia de fechamento e de vencimento.'],
	[/^card transactions come from/, 'Lançamentos do cartão vêm da importação da fatura. Aqui, só conta corrente.'],
	[/^reimbursements exceed/, 'O reembolso passa do valor da despesa (somando os reembolsos anteriores).'],
	[/^a reimbursement uses the category/, 'O reembolso usa a categoria da despesa. Troque a categoria na despesa.'],
	[/^categorize the reimbursed expense first/, 'Classifique a despesa antes de lançar o reembolso.'],
	[/^a reimbursement cannot be reimbursed|^only an expense/, 'Só uma despesa pode ser reembolsada.'],
	[/^amount cannot be less than what was already reimbursed/, 'O valor não pode ficar menor que o já reembolsado.'],
	[/^transaction has reimbursements/, 'A despesa tem reembolsos. Exclua os reembolsos antes.'],
	[/^imported transactions/, 'Lançamento importado da fatura: só a categoria, a observação e "ignorar" podem mudar.'],
	[/^month has \d+ uncategorized/, 'O mês tem lançamentos sem categoria. Classifique todos antes de fechar.'],
	[/^(account|transaction) not found|^reimbursed transaction not found/, 'Não encontrado. Talvez já tenha sido excluído; recarregue a página.'],
	[/^Validation failed/, 'Dados inválidos. Confira os campos.']
]

/**
 * @param {unknown} error ApiError (status, message) ou erro de rede
 * @param {string} [fallback]
 */
export function friendlyError(error, fallback = 'Não foi possível salvar. Tente de novo.') {
	const message = typeof error?.message === 'string' ? error.message : ''
	for (const [pattern, text] of KNOWN) {
		if (pattern.test(message)) return text
	}
	if (error?.status === 403) return 'Ação não permitida.'
	return fallback
}
