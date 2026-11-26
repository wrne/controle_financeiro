import { Suspense } from 'react'
import Link from 'next/link'
import { api } from '@/lib/api'
import { selectedPeriodAtRequest, todayAtRequest } from '@/lib/request-date'
import { PageHeader } from '@/components/ui'
import { MonthSwitcher } from '@/components/period-switcher'
import { TransactionsView } from './transactions-view'

export const metadata = { title: 'Lançamentos' }

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const FILTERS = ['pendentes', 'automaticos', 'ignorados']

export default function TransactionsPage({ searchParams }) {
	return (
		<Suspense fallback={<><PageHeader title="Lançamentos" /><p className="text-sm text-muted">Carregando…</p></>}>
			<Transactions searchParams={searchParams} />
		</Suspense>
	)
}

async function Transactions({ searchParams }) {
	const params = await searchParams
	const { year, month, now } = await selectedPeriodAtRequest(params)
	const today = await todayAtRequest()
	const view = params?.visao === 'agrupado' ? 'agrupado' : 'lista'
	const accountId = UUID_RE.test(params?.conta ?? '') ? params.conta : null
	const filter = FILTERS.includes(params?.filtro) ? params.filtro : null

	const query = new URLSearchParams({ year: String(year), month: String(month) })
	if (accountId) query.set('accountId', accountId)
	if (filter === 'pendentes') { query.set('pending', 'true'); query.set('ignored', 'false') }
	if (filter === 'automaticos') { query.set('auto', 'true'); query.set('ignored', 'false') }
	if (filter === 'ignorados') query.set('ignored', 'true')

	query.set('limit', '1000')
	const [transactions, accounts, groups, months] = await Promise.all([
		api(`/transactions?${query}`),
		api('/accounts?includeArchived=true'),
		api('/category-groups?includeArchived=true'),
		api(`/months/${year}`)
	])
	const pendingCount = months?.months?.[month - 1]?.pendingCount ?? 0
	const autoCount = months?.months?.[month - 1]?.autoCount ?? 0

	const keep = {}
	if (accountId) keep.conta = accountId
	if (filter) keep.filtro = filter
	if (view === 'agrupado') keep.visao = view

	return (
		<div>
			<PageHeader title="Lançamentos">
				<MonthSwitcher basePath="/lancamentos" year={year} month={month} params={keep} current={now} />
			</PageHeader>
			<p className="mb-4 text-sm text-muted">
				Mês de caixa: conta corrente pela data; cartão pela fatura (importada em <Link href="/faturas" className="underline">Configurações → Faturas</Link>). Sem categoria fica pendente e não entra no realizado.
				Ignorado continua na lista, mas fica fora de todos os totais. &quot;Agrupado&quot; junta os lançamentos de mesma descrição (sem cidade, parcela e acentos)
				para classificar todos de uma vez; com &quot;Pendentes&quot;, é a fila de classificação. Descrição que você já classificou 2 vezes ou mais na mesma categoria
				é classificada sozinha (na importação ou em &quot;Classificar pelo histórico&quot;) e aparece em &quot;Automáticos&quot; para revisar; as outras ganham uma sugestão.
			</p>
			<TransactionsView
				key={`${year}-${month}-${accountId}-${filter}-${view}`}
				transactions={transactions ?? []}
				accounts={accounts ?? []}
				groups={groups ?? []}
				year={year}
				month={month}
				accountId={accountId}
				filter={filter}
				view={view}
				pendingCount={pendingCount}
				autoCount={autoCount}
				today={today}
			/>
		</div>
	)
}
