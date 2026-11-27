'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { backendRequest } from '@/lib/api'
import { setSession } from '@/lib/session'
import { extractInviteCode, registerFormError } from '@/lib/invites'

const MESSAGES = {
	409: 'Esse login já está em uso. Escolha outro.',
	429: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.'
}

// IP do navegador, repassado ao backend para o limite de tentativas (só vale com TRUST_PROXY lá).
async function clientIp() {
	const forwarded = (await headers()).get('x-forwarded-for')
	return forwarded?.split(',').at(-1)?.trim() || undefined
}

/** Cadastro com convite e, em seguida, o login (a pessoa já entra). A senha nunca volta para o formulário. */
export async function register(_prevState, formData) {
	const values = {
		inviteCode: String(formData.get('inviteCode') ?? ''),
		name: String(formData.get('name') ?? '').trim(),
		login: String(formData.get('login') ?? '').trim().toLowerCase(),
		password: String(formData.get('password') ?? ''),
		confirm: String(formData.get('confirm') ?? '')
	}
	const keep = { inviteCode: values.inviteCode, name: values.name, login: values.login }
	const invalid = registerFormError(values)
	if (invalid) return { error: invalid, ...keep }

	const ip = await clientIp()
	const forward = ip ? { 'X-Forwarded-For': ip } : {}
	let result
	try {
		result = await backendRequest('/register', {
			method: 'POST',
			body: { inviteCode: extractInviteCode(values.inviteCode), name: values.name, login: values.login, password: values.password },
			headers: forward
		})
	} catch {
		return { error: 'Não foi possível falar com o servidor. Tente de novo.', ...keep }
	}

	if (result.status !== 200) {
		const message = String(result.body?.message ?? '')
		const error = MESSAGES[result.status]
			?? (/invite/i.test(message) ? 'Convite inválido, vencido ou já usado. Peça um novo a quem enviou.' : 'Não foi possível cadastrar. Confira os campos e tente de novo.')
		return { error, ...keep }
	}

	try {
		const logged = await backendRequest('/login', { method: 'POST', body: { login: values.login, password: values.password }, headers: forward })
		await setSession(logged.body?.data?.token)
	} catch {
		redirect('/login')
	}
	redirect('/')
}
