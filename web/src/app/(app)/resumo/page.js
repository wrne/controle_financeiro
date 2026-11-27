import { Suspense } from 'react'
import Link from 'next/link'
import { api } from '@/lib/api'
import { formatCents, formatBRL } from '@/lib/money'
import { MONTH_LONG } from '@/lib/dates'
import { selectedPeriodAtRequest } from '@/lib/request-date'
import { PageHeader, signedClass } from '@/components/ui'
import { MonthSwitcher } from '@/components/period-switcher'

export const metadata = { title: 'Resumo por Mês' }

export default function TrackingPage({ searchParams }) {
	return (
		<Suspense fallback={<><PageHeader title="Resumo por Mês" /><p className="text-sm text-muted">Carregando…</p></>}>
			<Tracking searchParams={searchParams} />
		</Suspense>
	)
}

/** Barra de uso do orçado (realizado / orçado). */
function UsageBar({ budget, actual, kind }) {
	if (budget <= 0) return null
	const ratio = actual / budget
	const width = Math.max(0, Math.min(1, ratio)) * 100
	const over = kind === 'DESPESA' && ratio > 1
	const color = over ? 'bg-red-500' : kind === 'DESPESA' && ratio > 0.85 ? 'bg-amber-500' : kind === 'RECEITA' ? 'bg-emerald-500' : 'bg-accent'
	return (
		<div className="h-1.5 w-full rounded-full bg-background" title={`${Math.round(ratio * 100)}% do orçado`}>
			<div className={`h-1.5 rounded-full ${color}`} style={{ width: `${width}%` }} />
		</div>
	)
}

function Card({ title, children }) {
	return (
		<section className="rounded-xl border border-line bg-surface p-4">
			<h2 className="mb-2 text-sm font-medium text-muted">{title}</h2>
			{children}
		</section>
	)
}

function Figure({ label, cents, className = '' }) {
	return (
		<div className="flex justify-between gap-3 text-sm">
			<span className="text-muted">{label}</span>
			<span className={`tabular-nums ${className}`}>{formatBRL(cents)}</span>
		</div>
	)
}

/** Recorrentes previstos e ainda não lançados: fora do realizado, mostrados à parte. */
function RecurringHint({ cents, year, month }) {
	return (
		<p className="mt-2 text-xs text-muted">
			Recorrentes a lançar: <span className="tabular-nums text-foreground">{formatBRL(cents)}</span>{' '}
			<Link href={`/lancamentos?ano=${year}&mes=${month}`} className="underline">lançar</Link>
		</p>
	)
}

async function Tracking({ searchParams }) {
	const params = await searchParams
	const { year, month, now } = await selectedPeriodAtRequest(params)
	const showAll = params?.todas === '1'
	const s = await api(`/summary/${year}/${month}`)

	const keep = showAll ? { todas: '1' } : {}
	const toggleHref = `/resumo?${new URLSearchParams({ ano: String(year), mes: String(month), ...(showAll ? {} : { todas: '1' }) })}`
	const { revenue, expense } = s.totals

	return (
		<div>
			<PageHeader title="Resumo por Mês">
				<span className={`rounded px-2 py-0.5 text-xs ${s.closed ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : 'bg-background text-muted'}`}>
					{s.closed ? 'Mês fechado' : 'Mês aberto'}
				</span>
				<MonthSwitcher basePath="/resumo" year={year} month={month} params={keep} current={now} />
			</PageHeader>
			<p className="mb-4 text-sm text-muted">
				Orçado × realizado por mês de caixa (a fatura do cartão pesa no mês do vencimento). Saldo = orçado − realizado: na despesa, quanto ainda pode gastar; na receita, quanto falta entrar.
			</p>

			<div className="mb-5 grid gap-3 md:grid-cols-3">
				<Card title="Despesas">
					<Figure label="Orçado" cents={expense.budgetCents} />
					<Figure label="Realizado" cents={expense.actualCents} />
					{expense.remainingCents >= 0
						? <Figure label="Ainda pode gastar" cents={expense.remainingCents} className="font-medium" />
						: <Figure label="Extrapolou" cents={-expense.remainingCents} className="font-medium text-red-600 dark:text-red-400" />}
					<div className="mt-2"><UsageBar budget={expense.budgetCents} actual={expense.actualCents} kind="DESPESA" /></div>
					{s.recurring?.expenseCents ? <RecurringHint cents={s.recurring.expenseCents} year={year} month={month} /> : null}
				</Card>
				<Card title="Receitas">
					<Figure label="Orçado" cents={revenue.budgetCents} />
					<Figure label="Realizado" cents={revenue.actualCents} />
					{revenue.remainingCents >= 0
						? <Figure label="Falta entrar" cents={revenue.remainingCents} className="font-medium" />
						: <Figure label="Receita extra" cents={-revenue.remainingCents} className="font-medium text-emerald-700 dark:text-emerald-400" />}
					<div className="mt-2"><UsageBar budget={revenue.budgetCents} actual={revenue.actualCents} kind="RECEITA" /></div>
					{s.recurring?.revenueCents ? <RecurringHint cents={s.recurring.revenueCents} year={year} month={month} /> : null}
				</Card>
				<Card title="Sem categoria">
					{s.pending.count > 0 ? (
						<>
							<p className="text-sm">
								<span className="font-medium text-amber-700 dark:text-amber-400">{s.pending.count} lançamento(s)</span>, {formatBRL(s.pending.amountCents)}, ainda fora do realizado.
							</p>
							<Link href={`/lancamentos?ano=${year}&mes=${month}&filtro=pendentes&visao=agrupado`} className="mt-2 inline-block text-sm underline">Classificar</Link>
						</>
					) : (
						<p className="text-sm text-muted">Nenhum pendente em <span className="capitalize">{MONTH_LONG[month - 1]}</span>.</p>
					)}
				</Card>
			</div>

			<div className="mb-2 flex justify-end">
				<Link href={toggleHref} className="text-sm text-muted underline">{showAll ? 'Esconder categorias sem orçado nem realizado' : 'Mostrar todas as categorias'}</Link>
			</div>

			<div className="overflow-x-auto rounded-xl border border-line bg-surface">
				<table className="w-full text-sm">
					<thead>
						<tr className="border-b border-line text-xs text-muted">
							<th className="px-3 py-2 text-left font-medium">Categoria</th>
							<th className="px-3 py-2 text-right font-medium">Orçado</th>
							<th className="px-3 py-2 text-right font-medium">Realizado</th>
							<th className="px-3 py-2 text-right font-medium">Saldo</th>
							<th className="w-40 px-3 py-2 font-medium"><span className="sr-only">Uso</span></th>
						</tr>
					</thead>
					{s.groups.map((g) => {
						const rows = g.categories.filter((c) => showAll || c.budgetCents !== 0 || c.actualCents !== 0)
						if (!rows.length && !showAll) return null
						return (
							<tbody key={g.id}>
								<tr className="border-t border-line bg-background/50 font-medium">
									<th scope="row" className="px-3 py-1.5 text-left">
										{g.name}
										<span className="ml-2 text-xs font-normal text-muted">{g.kind === 'RECEITA' ? 'receita' : 'despesa'}</span>
									</th>
									<td className="px-3 py-1.5 text-right tabular-nums">{formatCents(g.budgetCents)}</td>
									<td className="px-3 py-1.5 text-right tabular-nums">{formatCents(g.actualCents)}</td>
									<td className={`px-3 py-1.5 text-right tabular-nums ${g.kind === 'DESPESA' ? signedClass(g.remainingCents) : ''}`}>{formatCents(g.remainingCents)}</td>
									<td className="px-3 py-1.5"><UsageBar budget={g.budgetCents} actual={g.actualCents} kind={g.kind} /></td>
								</tr>
								{rows.map((c) => (
									<tr key={c.id} className={`border-t border-line/60 ${c.archived ? 'text-muted' : ''}`}>
										<td className="px-3 py-1.5 pl-6">
											{c.name}
											{c.archived && <span className="ml-2 rounded bg-background px-1.5 py-0.5 text-xs">arquivada</span>}
										</td>
										<td className="px-3 py-1.5 text-right tabular-nums">{formatCents(c.budgetCents)}</td>
										<td className="px-3 py-1.5 text-right tabular-nums">{formatCents(c.actualCents)}</td>
										<td className={`px-3 py-1.5 text-right tabular-nums ${g.kind === 'DESPESA' ? signedClass(c.remainingCents) : ''}`}>{formatCents(c.remainingCents)}</td>
										<td className="px-3 py-1.5"><UsageBar budget={c.budgetCents} actual={c.actualCents} kind={g.kind} /></td>
									</tr>
								))}
							</tbody>
						)
					})}
				</table>
			</div>
		</div>
	)
}
