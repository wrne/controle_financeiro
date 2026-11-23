import { Suspense } from 'react'
import { api } from '@/lib/api'
import { parseYear, parseMonth } from '@/lib/dates'
import { currentYearMonthAtRequest, todayAtRequest } from '@/lib/request-date'
import { PageHeader, MonthSwitcher } from '@/components/ui'
import { TransactionsView } from './transactions-view'

export const metadata = { title: 'Lançamentos' }

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const FILTERS = ['pendentes', 'ignorados']

export default function TransactionsPage({ searchParams }) {
	return (
		<Suspense fallback={<><PageHeader title="Lançamentos" /><p className="text-sm text-muted">Carregando…</p></>}>
			<Transactions searchParams={searchParams} />
		</Suspense>
	)
}

async function Transactions({ searchParams }) {
	const params = await searchParams
	const now = await currentYearMonthAtRequest()
	const today = await todayAtRequest()
	const year = parseYear(params?.ano, now.year)
	const month = parseMonth(params?.mes) ?? (year === now.year ? now.month : 1)
	const accountId = UUID_RE.test(params?.conta ?? '') ? params.conta : null
	const filter = FILTERS.includes(params?.filtro) ? params.filtro : null

	const query = new URLSearchParams({ year: String(year), month: String(month) })
	if (accountId) query.set('accountId', accountId)
	if (filter === 'pendentes') { query.set('pending', 'true'); query.set('ignored', 'false') }
	if (filter === 'ignorados') query.set('ignored', 'true')

	const [transactions, accounts, groups] = await Promise.all([
		api(`/transactions?${query}`),
		api('/accounts?includeArchived=true'),
		api('/category-groups?includeArchived=true')
	])

	const keep = {}
	if (accountId) keep.conta = accountId
	if (filter) keep.filtro = filter

	return (
		<div>
			<PageHeader title="Lançamentos">
				<MonthSwitcher basePath="/lancamentos" year={year} month={month} params={keep} />
			</PageHeader>
			<p className="mb-4 text-sm text-muted">
				Mês de caixa: conta corrente pela data; cartão pela fatura (importação na próxima etapa). Sem categoria fica pendente e não entra no realizado.
				Ignorado continua na lista, mas fica fora de todos os totais.
			</p>
			<TransactionsView
				key={`${year}-${month}-${accountId}-${filter}`}
				transactions={transactions ?? []}
				accounts={accounts ?? []}
				groups={groups ?? []}
				year={year}
				month={month}
				accountId={accountId}
				filter={filter}
				today={today}
			/>
		</div>
	)
}
