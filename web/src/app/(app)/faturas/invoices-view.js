'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { formatBRL } from '@/lib/money'
import { formatDateBR, MONTH_LONG } from '@/lib/dates'
import { Notice, primaryButtonClass, iconButtonClass, signedClass } from '@/components/ui'
import { ImportDialog } from './import-dialog'
import { undoImport } from './actions'

const monthLabel = (year, month) => `${MONTH_LONG[month - 1]}/${year}`

export function InvoicesView({ year, cards, periods, imports }) {
	const [error, setError] = useState(null)
	const [importing, setImporting] = useState(false)
	const [pending, startTransition] = useTransition()
	const activeCards = cards.filter((c) => !c.archivedAt)

	function undo(batch) {
		const text = `Desfazer a importação de ${batch.fileName} (${monthLabel(batch.cashYear, batch.cashMonth)})?\n` +
			`Os ${batch.insertedCount} lançamento(s) que ela trouxe serão apagados, com as categorias que você deu a eles.`
		if (!confirm(text)) return
		startTransition(async () => {
			const result = await undoImport(batch.id)
			setError(result.ok ? null : result.error)
		})
	}

	return (
		<div className={pending ? 'opacity-70 transition-opacity' : ''} aria-busy={pending}>
			{error && <Notice onClose={() => setError(null)}>{error}</Notice>}
			<div className="mb-4">
				<button type="button" className={primaryButtonClass} onClick={() => setImporting(true)} disabled={activeCards.length === 0}>
					Importar fatura
				</button>
			</div>

			<div className="flex flex-col gap-5">
				{cards.map((card) => {
					const cardPeriods = periods.filter((p) => p.accountId === card.id)
					if (card.archivedAt && cardPeriods.length === 0) return null
					return (
						<section key={card.id}>
							<h2 className="mb-2 font-medium">
								{card.name}
								<span className="ml-2 text-xs font-normal text-muted">fecha dia {card.closingDay}, vence dia {card.dueDay}{card.archivedAt ? ' · arquivada' : ''}</span>
							</h2>
							{cardPeriods.length === 0 ? (
								<p className="rounded-xl border border-line bg-surface px-3 py-4 text-sm text-muted">Nenhuma fatura importada com vencimento em {year}.</p>
							) : (
								<div className="overflow-x-auto rounded-xl border border-line bg-surface">
									<table className="w-full text-sm">
										<thead>
											<tr className="border-b border-line text-left text-xs text-muted">
												<th className="px-3 py-2 font-medium">Mês de caixa</th>
												<th className="px-2 py-2 font-medium">Compras de</th>
												<th className="px-2 py-2 font-medium">Vencimento</th>
												<th className="px-2 py-2 text-right font-medium">Lançamentos</th>
												<th className="px-2 py-2 text-right font-medium">Pendentes</th>
												<th className="px-3 py-2 text-right font-medium">Total</th>
											</tr>
										</thead>
										{cardPeriods.map((p) => (
											<PeriodRows key={p.id} period={p} batches={imports.filter((b) => b.periodId === p.id)} onUndo={undo} disabled={pending} />
										))}
									</table>
								</div>
							)}
						</section>
					)
				})}
			</div>

			{importing && <ImportDialog cards={activeCards} onClose={() => setImporting(false)} />}
		</div>
	)
}

function PeriodRows({ period: p, batches, onUndo, disabled }) {
	const month = `ano=${p.cashYear}&mes=${p.cashMonth}`
	return (
		<tbody>
			<tr className="border-t border-line">
				<td className="px-3 py-1.5 font-medium capitalize">{monthLabel(p.cashYear, p.cashMonth)}</td>
				<td className="whitespace-nowrap px-2 py-1.5 tabular-nums text-muted">{formatDateBR(p.startDate)} a {formatDateBR(p.closingDate)}</td>
				<td className="whitespace-nowrap px-2 py-1.5 tabular-nums">{formatDateBR(p.dueDate)}</td>
				<td className="px-2 py-1.5 text-right tabular-nums">
					<Link href={`/lancamentos?${month}&conta=${p.accountId}`} className="underline decoration-line">{p.transactionCount}</Link>
				</td>
				<td className="px-2 py-1.5 text-right tabular-nums">
					{p.pendingCount > 0
						? <Link href={`/lancamentos?${month}&filtro=pendentes&visao=agrupado`} className="font-medium text-amber-700 underline dark:text-amber-400">{p.pendingCount}</Link>
						: <span className="text-muted">0</span>}
				</td>
				<td className={`px-3 py-1.5 text-right tabular-nums ${signedClass(p.totalCents)}`}>{formatBRL(p.totalCents)}</td>
			</tr>
			{batches.map((b, i) => (
				<tr key={b.id} className="text-xs text-muted">
					<td colSpan={5} className="px-3 py-1 pl-6">
						Importada em {new Date(b.createdAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })}
						{' · '}{b.fileName}{b.partial ? ' (fatura aberta)' : ''}
						{' · '}{b.insertedCount} nova(s){b.duplicateCount ? `, ${b.duplicateCount} já existia(m)` : ''}{b.removedCount ? `, ${b.removedCount} removida(s)` : ''}
					</td>
					<td className="px-3 py-1 text-right">
						{i === 0 && (
							<button type="button" className={iconButtonClass} onClick={() => onUndo(b)} disabled={disabled} title="Apaga os lançamentos que esta importação trouxe">
								Desfazer
							</button>
						)}
					</td>
				</tr>
			))}
		</tbody>
	)
}
