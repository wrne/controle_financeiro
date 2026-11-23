import { Suspense } from 'react'
import { api } from '@/lib/api'
import { PageHeader } from '@/components/ui'
import { AccountsManager } from './accounts-manager'

export const metadata = { title: 'Contas' }

export default function AccountsPage() {
	return (
		<div>
			<PageHeader title="Contas" />
			<p className="mb-4 text-sm text-muted">
				Conta corrente: o lançamento pesa no mês da data. Cartão: a fatura inteira, parcelas inclusive, pesa no mês do vencimento.
				Os dias do cartão são fixos no mês; num mês mais curto, vale o último dia.
			</p>
			<Suspense fallback={<p className="text-sm text-muted">Carregando…</p>}>
				<Accounts />
			</Suspense>
		</div>
	)
}

async function Accounts() {
	const accounts = await api('/accounts?includeArchived=true')
	return <AccountsManager accounts={accounts ?? []} />
}
