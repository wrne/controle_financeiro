'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { register } from './actions'

const inputClass = 'rounded-md border border-line bg-surface px-3 py-2 text-base font-normal'

export function RegisterForm({ code }) {
	const [state, formAction, pending] = useActionState(register, { error: null, inviteCode: code, name: '', login: '' })

	return (
		<form action={formAction} className="flex flex-col gap-4">
			{state.error && (
				<p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-100">{state.error}</p>
			)}

			<label className="flex flex-col gap-1 text-sm font-medium">
				Código do convite
				<input name="inviteCode" defaultValue={state.inviteCode} required autoComplete="off" autoCapitalize="none" spellCheck={false} className={`${inputClass} font-mono text-sm`} />
				<span className="text-xs font-normal text-muted">Vale por 24 horas e para um cadastro só. Pode colar o link recebido.</span>
			</label>

			<label className="flex flex-col gap-1 text-sm font-medium">
				Nome
				<input name="name" defaultValue={state.name} required maxLength={50} autoComplete="name" className={inputClass} />
			</label>

			<label className="flex flex-col gap-1 text-sm font-medium">
				Login
				<input name="login" defaultValue={state.login} required minLength={3} maxLength={50} autoComplete="username" autoCapitalize="none" pattern="[A-Za-z0-9._\-]+" className={inputClass} />
				<span className="text-xs font-normal text-muted">Letras, números, ponto, hífen ou sublinhado.</span>
			</label>

			<label className="flex flex-col gap-1 text-sm font-medium">
				Senha
				<input name="password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" className={inputClass} />
				<span className="text-xs font-normal text-muted">Ao menos 8 caracteres.</span>
			</label>

			<label className="flex flex-col gap-1 text-sm font-medium">
				Confirme a senha
				<input name="confirm" type="password" required minLength={8} maxLength={128} autoComplete="new-password" className={inputClass} />
			</label>

			<button type="submit" disabled={pending} className="rounded-md bg-accent px-4 py-2 font-medium text-white hover:opacity-90 disabled:opacity-60">
				{pending ? 'Cadastrando…' : 'Cadastrar e entrar'}
			</button>
			<p className="text-center text-sm text-muted">Já tem conta? <Link href="/login" className="underline">Entrar</Link></p>
		</form>
	)
}
