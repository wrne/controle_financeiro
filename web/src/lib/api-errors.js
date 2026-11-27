// Mensagens da API (em inglês, para quem integra) traduzidas para a tela.

const KNOWN = [
	[/^category is in use/, 'A categoria tem orçado ou lançamentos. Arquive em vez de excluir.'],
	[/^group has categories/, 'O grupo tem categorias. Mova ou exclua as categorias, ou arquive o grupo.'],
	[/^pattern is empty/, 'O padrão ficou vazio depois de normalizado. Use letras ou números.'],
	[/^prefix too short/, 'Prefixo curto demais: use ao menos 2 letras ou números.'],
	[/^rule not found/, 'Regra não encontrada. Talvez já tenha sido excluída; recarregue a página.'],
	[/^Duplicate record/, 'Já existe um item igual aqui (mesmo nome, ou regra com o mesmo tipo e padrão).'],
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
	[/^invoices are imported into a credit card account/, 'A fatura é importada numa conta de cartão de crédito.'],
	[/^only \.xlsx files are accepted|^the file is not a valid \.xlsx|^could not read the file/, 'O arquivo precisa ser a planilha .xlsx exportada do Itaú.'],
	[/^file too large/, 'Arquivo grande demais (máximo de 2 MB).'],
	[/^not an Itaú invoice/, 'O arquivo não parece uma fatura do Itaú (não achei o vencimento ou a tabela de lançamentos).'],
	[/^month is closed; reopen it before importing/, 'O mês de caixa desta fatura está fechado. Reabra o mês no Resultado antes de importar.'],
	[/^month is closed; reopen it before undoing/, 'O mês de caixa desta fatura está fechado. Reabra o mês no Resultado antes de desfazer.'],
	[/^undo the newer import/, 'Desfaça antes a importação mais recente desta fatura.'],
	[/^an imported transaction has reimbursements|^a transaction that left the invoice has reimbursements/, 'Um lançamento da fatura tem reembolso ligado. Exclua o reembolso antes.'],
	[/^import not found/, 'Importação não encontrada. Talvez já tenha sido desfeita; recarregue a página.'],
	[/^(account|transaction) not found|^reimbursed transaction not found/, 'Não encontrado. Talvez já tenha sido excluído; recarregue a página.'],
	[/^recurring transactions are only for checking accounts/, 'Só lançamento da conta corrente pode repetir: o que é pago no cartão chega pela fatura.'],
	[/^end month must not be before the start month/, 'O último mês da repetição não pode ser antes do primeiro.'],
	[/^recurring transaction has launched transactions/, 'A repetição já tem lançamentos neste mês ou depois. Exclua-os antes de parar.'],
	[/^only manual transactions can repeat/, 'Só lançamento manual da conta corrente pode repetir (o do cartão vem da fatura).'],
	[/^a reimbursement cannot repeat/, 'Reembolso não pode repetir.'],
	[/^choose a category to repeat/, 'Escolha a categoria para repetir o lançamento.'],
	[/^recurring transaction not found/, 'Repetição não encontrada. Talvez já tenha parado; recarregue a página.'],
	[/^recurring transaction is not active in this month/, 'A repetição não vale neste mês (fora do início ou do fim).'],
	[/^already launched in this month; delete/, 'Já foi lançado neste mês. Exclua o lançamento antes de pular.'],
	[/^already launched in this month/, 'Já foi lançado neste mês.'],
	[/^date must be in the month being launched/, 'A data precisa ser do mês que está sendo lançado.'],
	[/^a recurring transaction stays in its month/, 'Lançamento que repete fica no seu mês: mude o dia, não o mês.'],
	[/^month is closed; reopen it first/, 'O mês está fechado. Reabra o mês no Resultado antes.'],
	[/^invite was already used/, 'O convite já foi usado: não dá para revogar.'],
	[/^invite not found/, 'Convite não encontrado. Talvez já tenha sido revogado; recarregue a página.'],
	[/^Route not allowed/, 'Só o administrador pode fazer isso.'],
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
