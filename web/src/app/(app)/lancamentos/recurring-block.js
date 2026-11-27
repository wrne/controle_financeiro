'use client'

import { useState } from 'react'
import { formatBRL } from '@/lib/money'
import { formatDateBR } from '@/lib/dates'
import { daysInMonth } from '@/lib/recurring'
import { Modal } from '@/components/modal'
import { MoneyInput } from '@/components/money-input'
import { inputClass, buttonClass, primaryButtonClass, iconButtonClass, signedClass } from '@/components/ui'
import { launchRecurring, launchAllRecurring, skipRecurring, stopRecurring } from './actions'

/**
 * Recorrentes do mês ainda a lançar (previstos: fora do realizado até serem lançados) e os pulados.
 * Os já lançados aparecem na lista, com a marca "recorrente".
 */
export function RecurringBlock({ occurrences, categories, year, month, closed, run, disabled, onInfo }) {
	const [launching, setLaunching] = useState(null)
	const pending = occurrences.filter((o) => o.status === 'PENDING')
	const skipped = occurrences.filter((o) => o.status === 'SKIPPED')
	if (!pending.length && !skipped.length) return null

	const kindOf = (o) => categories.get(o.categoryId)?.kind
	const expense = pending.filter((o) => kindOf(o) !== 'RECEITA').reduce((acc, o) => acc + o.amountCents, 0)
	const revenue = pending.filter((o) => kindOf(o) === 'RECEITA').reduce((acc, o) => acc + o.amountCents, 0)

	async function launchAll() {
		let data = null
		const ok = await run(async () => {
			const result = await launchAllRecurring(year, month)
			data = result.data
			return result
		})
		if (ok && data) {
			onInfo(data.failed.length
				? `${data.launched} lançado(s). Não deu para lançar: ${data.failed.map((f) => f.description).join(', ')} (confira a conta e a categoria em Recorrentes).`
				: `${data.launched} recorrente(s) lançado(s).`)
		}
	}

	return (
		<section className="mb-4 rounded-xl border border-dashed border-accent/50 bg-surface">
			<div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line/60 px-3 py-2">
				<h2 className="font-medium">A lançar</h2>
				<span className="text-sm text-muted">
					{pending.length} recorrente(s) previsto(s), ainda fora do realizado
					{expense !== 0 && <> · despesas <span className="tabular-nums text-foreground">{formatBRL(expense)}</span></>}
					{revenue !== 0 && <> · receitas <span className="tabular-nums text-foreground">{formatBRL(revenue)}</span></>}
				</span>
				<span className="flex-1" />
				{pending.length > 0 && (
					<button type="button" className={primaryButtonClass} onClick={launchAll} disabled={disabled || closed} title={closed ? 'O mês está fechado' : 'Lança todos com a data e o valor previstos'}>
						Lançar todos
					</button>
				)}
			</div>
			{pending.length > 0 && (
				<table className="w-full text-sm">
					<tbody>
						{pending.map((o) => {
							const category = categories.get(o.categoryId)
							return (
								<tr key={o.recurringId} className="border-t border-line/60 first:border-t-0">
									<td className="whitespace-nowrap px-3 py-1.5 tabular-nums text-muted">{formatDateBR(o.date)}</td>
									<td className="px-2 py-1.5">{o.description}</td>
									<td className="px-2 py-1.5 text-muted">{category ? category.name : '—'}</td>
									<td className={`whitespace-nowrap px-2 py-1.5 text-right tabular-nums ${signedClass(o.amountCents)}`}>
										{formatBRL(o.amountCents)}
										{category?.kind === 'RECEITA' && <span className="ml-1 text-xs text-emerald-700 dark:text-emerald-400" title="Receita">↑</span>}
									</td>
									<td className="whitespace-nowrap px-3 py-1.5 text-right">
										<button type="button" className={iconButtonClass} onClick={() => setLaunching(o)} disabled={disabled || closed}>Lançar</button>
										<button type="button" className={iconButtonClass} onClick={() => run(() => skipRecurring(o.recurringId, year, month, true))} disabled={disabled || closed} title="Este mês não teve: deixa de aparecer como a lançar">Pular</button>
										<button type="button" className={`${iconButtonClass} hover:text-red-600`} onClick={() => { if (confirm(`Parar de repetir "${o.description}" a partir deste mês? Os meses já lançados ficam.`)) run(() => stopRecurring(o.recurringId, year, month)) }} disabled={disabled} title="Não repetir mais a partir deste mês">Parar</button>
									</td>
								</tr>
							)
						})}
					</tbody>
				</table>
			)}
			{skipped.length > 0 && (
				<p className="border-t border-line/60 px-3 py-1.5 text-xs text-muted">
					Pulado(s) neste mês:{' '}
					{skipped.map((o, i) => (
						<span key={o.recurringId}>
							{i > 0 && ', '}
							{o.description}{' '}
							<button type="button" className="underline hover:text-foreground" onClick={() => run(() => skipRecurring(o.recurringId, year, month, false))} disabled={disabled || closed}>voltar a prever</button>
						</span>
					))}
				</p>
			)}
			{closed && <p className="border-t border-line/60 px-3 py-1.5 text-xs text-muted">O mês está fechado: reabra no Resultado para lançar ou pular.</p>}
			{launching && (
				<LaunchDialog occurrence={launching} year={year} month={month} run={run} onClose={() => setLaunching(null)} />
			)}
		</section>
	)
}

/** Confirma o lançamento: data e valor podem mudar. Valor novo vale para os próximos meses, a não ser "só este mês". */
function LaunchDialog({ occurrence, year, month, run, onClose }) {
	const [date, setDate] = useState(occurrence.date)
	const [cents, setCents] = useState(Math.abs(occurrence.amountCents))
	const [onlyThisMonth, setOnlyThisMonth] = useState(false)
	const sign = occurrence.amountCents < 0 ? -1 : 1
	const signed = cents ? sign * Math.abs(cents) : null
	const changed = signed !== null && signed !== occurrence.amountCents
	const mm = String(month).padStart(2, '0')

	async function submit(event) {
		event.preventDefault()
		if (signed === null) return
		const ok = await run(() => launchRecurring(occurrence.recurringId, {
			year, month,
			date: date !== occurrence.date ? date : undefined,
			amountCents: changed ? signed : undefined,
			onlyThisMonth: changed && onlyThisMonth
		}))
		if (ok) onClose()
	}

	return (
		<Modal title={`Lançar: ${occurrence.description}`} onClose={onClose}>
			<form onSubmit={submit} className="flex flex-col gap-3 text-sm">
				<div className="grid gap-3 sm:grid-cols-2">
					<label className="flex flex-col gap-1">
						<span className="text-xs text-muted">Data</span>
						<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required className={inputClass}
							min={`${year}-${mm}-01`} max={`${year}-${mm}-${String(daysInMonth(year, month)).padStart(2, '0')}`} />
					</label>
					<label className="flex flex-col gap-1">
						<span className="text-xs text-muted">Valor{sign < 0 ? ' (abatimento)' : ''}</span>
						<MoneyInput defaultCents={cents} onChangeCents={setCents} label="Valor" required autoFocus />
					</label>
				</div>
				<p className="text-xs text-muted">Previsto: {formatBRL(occurrence.amountCents)} em {formatDateBR(occurrence.date)}.</p>
				{changed && (
					<div className="rounded-md bg-background px-3 py-2">
						<label className="flex items-center gap-2">
							<input type="checkbox" checked={onlyThisMonth} onChange={(e) => setOnlyThisMonth(e.target.checked)} />
							Só este mês
						</label>
						<p className="mt-1 text-xs text-muted">
							{onlyThisMonth
								? `Os próximos meses continuam com ${formatBRL(occurrence.amountCents)}.`
								: `Reajuste: os próximos meses passam a ${formatBRL(signed)}. Os meses anteriores não mudam.`}
						</p>
					</div>
				)}
				<div className="flex justify-end gap-2">
					<button type="button" onClick={onClose} className={buttonClass}>Cancelar</button>
					<button type="submit" className={primaryButtonClass} disabled={signed === null}>Lançar</button>
				</div>
			</form>
		</Modal>
	)
}
