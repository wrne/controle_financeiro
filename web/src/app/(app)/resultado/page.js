import { Suspense } from 'react'
import { api } from '@/lib/api'
import { formatCents } from '@/lib/money'
import { MONTH_SHORT, MONTH_LONG } from '@/lib/dates'
import { selectedPeriodAtRequest } from '@/lib/request-date'
import { PageHeader, signedClass } from '@/components/ui'
import { YearSwitcher } from '@/components/period-switcher'
import { RESULT_LINES } from '@/components/result-lines'
import { MonthCloseButton } from './month-close-button'

export const metadata = { title: 'Resultado' }

export default function ResultPage({ searchParams }) {
	return (
		<Suspense fallback={<><PageHeader title="Resultado" /><p className="text-sm text-muted">Carregando…</p></>}>
			<Result searchParams={searchParams} />
		</Suspense>
	)
}

async function Result({ searchParams }) {
	const params = await searchParams
	const { year, month: selectedMonth, now } = await selectedPeriodAtRequest(params)
	const [result, monthsInfo] = await Promise.all([api(`/results/${year}`), api(`/months/${year}`)])
	const currentMonth = year === now.year ? now.month : null

	return (
		<div>
			<PageHeader title="Resultado">
				<YearSwitcher basePath="/resultado" year={year} month={selectedMonth} currentYear={now.year} />
			</PageHeader>
			<p className="mb-4 text-sm text-muted">
				Receita bruta − Despesas de trabalho − Investimentos − Despesas pessoais = Resultado líquido.
				Mês fechado usa o realizado; mês aberto usa o orçado. Feche o mês quando todos os lançamentos estiverem classificados.
			</p>

			<div className="overflow-x-auto rounded-xl border border-line bg-surface">
				<table className="w-full border-collapse text-sm">
					<thead>
						<tr className="border-b border-line text-xs text-muted">
							<th className="sticky left-0 z-10 bg-surface px-3 py-2 text-left font-medium">R$</th>
							{MONTH_SHORT.map((m, i) => (
								<th key={m} className={`px-2 py-2 text-right font-medium ${currentMonth === i + 1 ? 'text-foreground' : ''}`}>{m}</th>
							))}
							<th className="px-3 py-2 text-right font-medium">Ano</th>
						</tr>
						<tr className="border-b border-line text-xs text-muted">
							<th className="sticky left-0 z-10 bg-surface px-3 py-1 text-left font-normal">Situação</th>
							{result.months.map((m, i) => (
								<th key={m.month} className="px-1 py-1 text-right">
									<MonthCloseButton year={year} month={m.month} closed={m.closed} pendingCount={monthsInfo.months[i].pendingCount} label={`${MONTH_LONG[i]} de ${year}`} />
								</th>
							))}
							<th className="px-3 py-1 text-right font-normal">{result.closedMonths.length} fechado(s)</th>
						</tr>
					</thead>
					<tbody>
						{RESULT_LINES.map((line) => {
							const value = (v) => v * line.sign
							const rowClass = line.final ? 'border-t-2 border-line font-semibold' : line.subtotal ? 'border-t border-line font-medium bg-background/50' : 'border-t border-line/60'
							return (
								<tr key={line.key} className={rowClass}>
									<th scope="row" className={`sticky left-0 z-10 px-3 py-1.5 text-left ${line.subtotal ? 'bg-background' : 'bg-surface'} ${line.subtotal ? '' : 'font-normal'}`}>{line.label}</th>
									{result.months.map((m) => (
										<td key={m.month} className={`px-2 py-1.5 text-right tabular-nums ${signedClass(value(m[line.key]))} ${currentMonth === m.month ? 'bg-accent/5' : ''} ${m.closed ? 'bg-emerald-50/60 dark:bg-emerald-950/30' : ''}`}>
											{formatCents(value(m[line.key]))}
										</td>
									))}
									<td className={`px-3 py-1.5 text-right tabular-nums ${signedClass(value(result.total[line.key]))}`}>{formatCents(value(result.total[line.key]))}</td>
								</tr>
							)
						})}
					</tbody>
					<tbody className="text-xs text-muted">
						<tr className="border-t-2 border-line">
							<th scope="row" className="sticky left-0 z-10 bg-surface px-3 py-1.5 text-left font-normal">Resultado orçado</th>
							{result.months.map((m) => (
								<td key={m.month} className={`px-2 py-1.5 text-right tabular-nums ${signedClass(m.budget.netResultCents)}`}>{formatCents(m.budget.netResultCents)}</td>
							))}
							<td className={`px-3 py-1.5 text-right tabular-nums ${signedClass(result.budgetTotal.netResultCents)}`}>{formatCents(result.budgetTotal.netResultCents)}</td>
						</tr>
						<tr className="border-t border-line/60">
							<th scope="row" className="sticky left-0 z-10 bg-surface px-3 py-1.5 text-left font-normal">Resultado realizado</th>
							{result.months.map((m) => (
								<td key={m.month} className={`px-2 py-1.5 text-right tabular-nums ${signedClass(m.actual.netResultCents)}`} title={m.closed ? undefined : 'Parcial: mês aberto'}>
									{formatCents(m.actual.netResultCents)}{m.closed ? '' : '*'}
								</td>
							))}
							<td className={`px-3 py-1.5 text-right tabular-nums ${signedClass(result.actualTotal.netResultCents)}`}>{formatCents(result.actualTotal.netResultCents)}</td>
						</tr>
					</tbody>
				</table>
			</div>
			<p className="mt-2 text-xs text-muted">* Mês aberto: o realizado é parcial (até o que já foi lançado e classificado).</p>
		</div>
	)
}
