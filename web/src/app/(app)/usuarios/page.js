import { Suspense } from 'react'
import { unstable_rethrow } from 'next/navigation'
import { api } from '@/lib/api'
import { PageHeader } from '@/components/ui'
import { InvitesManager } from './invites-manager'

export const metadata = { title: 'Usuários' }

export default function UsersPage() {
	return (
		<div>
			<PageHeader title="Usuários" />
			<p className="mb-4 text-sm text-muted">
				Para alguém criar a própria conta, gere um convite e envie o link (ou o código). O convite vale por 24 horas e para um cadastro só;
				a pessoa escolhe login e senha, e cada conta vê só os próprios dados. O código aparece uma vez: guardamos só uma versão cifrada dele.
			</p>
			<Suspense fallback={<p className="text-sm text-muted">Carregando…</p>}>
				<Invites />
			</Suspense>
		</div>
	)
}

async function Invites() {
	let invites = null
	try {
		invites = (await api('/invites')) ?? []
	} catch (error) {
		unstable_rethrow(error)
		if (error?.status !== 403) throw error
	}
	if (invites === null) return <p className="text-sm text-muted">Só o administrador gera convites.</p>
	return <InvitesManager invites={invites} />
}
