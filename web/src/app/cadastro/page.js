import { Suspense } from 'react'
import { extractInviteCode } from '@/lib/invites'
import { RegisterForm } from './register-form'

export const metadata = { title: 'Cadastro', referrer: 'no-referrer' }

export default function RegisterPage({ searchParams }) {
	return (
		<main className="flex flex-1 items-center justify-center px-4 py-12">
			<div className="w-full max-w-sm rounded-xl border border-line bg-surface p-6 shadow-sm">
				<h1 className="mb-1 text-xl font-semibold">Criar conta</h1>
				<p className="mb-6 text-sm text-muted">O cadastro precisa de um convite de quem já usa o Meu Controle Financeiro.</p>
				<Suspense fallback={<RegisterForm code="" />}>
					<RegisterFormWithParams searchParams={searchParams} />
				</Suspense>
			</div>
		</main>
	)
}

async function RegisterFormWithParams({ searchParams }) {
	const params = await searchParams
	return <RegisterForm code={extractInviteCode(params?.convite)} />
}
