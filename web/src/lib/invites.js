// Regras de tela dos convites e do cadastro (funções puras, testadas).

export const INVITE_STATUS_LABEL = { VALID: 'Válido', USED: 'Usado', EXPIRED: 'Vencido' }

/** Link para enviar: /cadastro?convite=<código>. */
export function inviteLink(origin, code) {
	const url = new URL('/cadastro', origin)
	url.searchParams.set('convite', code)
	return url.toString()
}

/** Código vindo da URL ou colado (aceita o link inteiro). Devolve o código ou ''. */
export function extractInviteCode(value) {
	const text = String(value ?? '').trim()
	const fromLink = /[?&]convite=([A-Za-z0-9_-]{32})(?:&|$)/.exec(text)
	if (fromLink) return fromLink[1]
	return /^[A-Za-z0-9_-]{32}$/.test(text) ? text : ''
}

/**
 * Confere o formulário de cadastro antes de enviar (o backend confere de novo).
 * @returns {string|null} mensagem de erro
 */
export function registerFormError({ inviteCode, name, login, password, confirm }) {
	if (!extractInviteCode(inviteCode)) return 'Informe o código do convite (ou cole o link recebido).'
	if (!String(name ?? '').trim()) return 'Informe seu nome.'
	const l = String(login ?? '').trim().toLowerCase()
	if (l.length < 3 || l.length > 50 || !/^[a-z0-9._-]+$/.test(l)) return 'Login com 3 a 50 caracteres: letras, números, ponto, hífen ou sublinhado.'
	if (String(password ?? '').length < 8) return 'A senha precisa ter ao menos 8 caracteres.'
	if (String(password).length > 128) return 'Senha longa demais (máximo de 128 caracteres).'
	if (password !== confirm) return 'A confirmação não confere com a senha.'
	return null
}
