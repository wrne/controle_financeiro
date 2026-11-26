import { Suspense } from 'react'
import Link from 'next/link'
import { api } from '@/lib/api'
import { selectedPeriodAtRequest } from '@/lib/request-date'
import { PageHeader } from '@/components/ui'
import { MonthSwitcher, YearSwitcher } from '@/components/period-switcher'
import { BudgetView } from './budget-view'

export const metadata = { title: 'Orçamento' }

export default function BudgetPage({ searchParams }) {
	return (
		<Suspense fallback={<><PageHeader title="Orçamento" /><p className="text-sm text-muted">Carregando…</p></>}>
			<Budget searchParams={searchParams} />
		</Suspense>
	)
}

async function Budget({ searchParams }) {
	const params = await searchParams
	// Visão do ano sem ?mes=; visão do mês com ?mes=. O mês guardado (das outras telas) abre a visão do mês.
	const period = await selectedPeriodAtRequest(params)
	const { year, now } = period
	const month = period.monthInUrl ? period.month : null
	const grid = await api(`/budget/${year}`)
	const tab = (active) => `rounded-md px-3 py-1 text-sm ${active ? 'bg-accent text-white' : 'text-muted hover:text-foreground'}`

	return (
		<div>
			<PageHeader title="Orçamento">
				<div className="flex rounded-lg border border-line bg-surface p-0.5">
					<Link href={`/orcamento?ano=${year}`} className={tab(month === null)}>Ano</Link>
					<Link href={`/orcamento?ano=${year}&mes=${period.month}`} className={tab(month !== null)}>Mês</Link>
				</div>
				{month !== null
					? <MonthSwitcher basePath="/orcamento" year={year} month={month} current={now} />
					: <YearSwitcher basePath="/orcamento" year={year} month={period.month} currentYear={now.year} />}
			</PageHeader>
			<p className="mb-4 text-sm text-muted">
				Clique num valor para editar. Enter salva, Esc cancela, vazio remove. Durante a edição, → copia o valor para os meses seguintes e 💬 abre o comentário da célula (marca laranja no canto).
			</p>
			<BudgetView key={year} initialGrid={grid} year={year} month={month} />
		</div>
	)
}
