import { Suspense } from 'react'
import Link from 'next/link'
import { api } from '@/lib/api'
import { selectedPeriodAtRequest } from '@/lib/request-date'
import { PageHeader } from '@/components/ui'
import { YearSwitcher } from '@/components/period-switcher'
import { InvoicesView } from './invoices-view'

export const metadata = { title: 'Faturas' }

export default function InvoicesPage({ searchParams }) {
	return (
		<Suspense fallback={<><PageHeader title="Faturas" /><p className="text-sm text-muted">Carregando…</p></>}>
			<Invoices searchParams={searchParams} />
		</Suspense>
	)
}

async function Invoices({ searchParams }) {
	const params = await searchParams
	const { year, month, now } = await selectedPeriodAtRequest(params)

	const [accounts, periods, imports] = await Promise.all([
		api('/accounts?includeArchived=true'),
		api(`/periods?year=${year}`),
		api(`/imports?year=${year}`)
	])
	const cards = (accounts ?? []).filter((a) => a.type === 2)

	return (
		<div>
			<PageHeader title="Faturas">
				<YearSwitcher basePath="/faturas" year={year} month={month} currentYear={now.year} />
			</PageHeader>
			<p className="mb-4 text-sm text-muted">
				Cada fatura pesa inteira no mês do vencimento (mês de caixa), parcelas inclusive; a data da compra é só informativa.
				O pagamento da fatura anterior que aparece no arquivo é ignorado. Reimportar a mesma fatura (por exemplo, a aberta, mais tarde) só traz as linhas novas.
			</p>
			{cards.length === 0 ? (
				<p className="text-sm text-muted">Cadastre uma conta de cartão de crédito em <Link href="/contas" className="underline">Contas</Link> para importar a fatura.</p>
			) : (
				<InvoicesView year={year} cards={cards} periods={periods ?? []} imports={imports ?? []} />
			)}
		</div>
	)
}
