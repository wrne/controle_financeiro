'use client'

import { useMemo, useState } from 'react'
import { formatBRL } from '@/lib/money'
import { formatDateBR } from '@/lib/dates'
import { groupBySameKey } from '@/lib/transactions'
import { primaryButtonClass, iconButtonClass, signedClass } from '@/components/ui'
import { CategorySelect } from '@/components/category-select'
import { categorizeTransactions } from './actions'

/**
 * Modo "Agrupado" de Lançamentos: um grupo por descrição normalizada, com a categoria aplicada a todos de uma vez.
 * Com o filtro de pendentes, é a fila de classificação.
 */
export function GroupedView({ transactions, accounts, groups, categories, run, disabled, filter }) {
	const grouped = useMemo(() => groupBySameKey(transactions), [transactions])
	const accountName = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts])

	if (!grouped.length) {
		return (
			<p className="rounded-xl border border-line bg-surface px-4 py-6 text-center text-sm text-muted">
				{filter === 'pendentes' ? 'Nenhum lançamento pendente neste mês.' : `Nenhum lançamento neste mês${filter ? ' com esse filtro' : ''}.`}
			</p>
		)
	}

	return (
		<ul className="flex flex-col gap-2">
			{grouped.map((g) => (
				<Group
					key={g.key}
					group={g}
					groups={groups}
					categories={categories}
					accountName={accountName}
					disabled={disabled}
					onApply={(ids, categoryId) => run(() => categorizeTransactions(ids, categoryId))}
				/>
			))}
		</ul>
	)
}

function CategoryStatus({ group, categories }) {
	const ids = group.categoryIds
	if (group.pendingCount > 0 && ids.length === 1) return <span className="text-amber-700 dark:text-amber-400">pendente</span>
	if (ids.length === 1) {
		const c = categories.get(ids[0])
		return <span>{c ? c.name : 'categoria removida'}<span className="text-muted">{c ? ` · ${c.groupName}` : ''}</span></span>
	}
	return (
		<span>
			{ids.length} categorias
			{group.pendingCount > 0 && <span className="text-amber-700 dark:text-amber-400"> · {group.pendingCount} pendente(s)</span>}
		</span>
	)
}

function Group({ group, groups, categories, accountName, disabled, onApply }) {
	const single = group.categoryIds.length === 1 ? group.categoryIds[0] : null
	const [categoryId, setCategoryId] = useState(single)
	const [open, setOpen] = useState(false)
	const ids = group.transactions.map((t) => t.id)
	const changed = categoryId !== null && !(group.categoryIds.length === 1 && group.categoryIds[0] === categoryId)

	return (
		<li className={`rounded-xl border bg-surface ${group.pendingCount > 0 ? 'border-amber-300 dark:border-amber-800' : 'border-line'}`}>
			<div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
				<button type="button" onClick={() => setOpen(!open)} className={iconButtonClass} aria-expanded={open} aria-label={open ? 'Fechar o grupo' : 'Abrir o grupo'}>
					{open ? '▾' : '▸'}
				</button>
				<div className="min-w-48 flex-1">
					<div className="font-medium">{group.label}</div>
					<div className="text-xs text-muted">{group.count} lançamento(s) · <CategoryStatus group={group} categories={categories} /></div>
				</div>
				<span className={`tabular-nums ${signedClass(group.totalCents)}`}>{formatBRL(group.totalCents)}</span>
				<CategorySelect groups={groups} value={categoryId} onChange={setCategoryId} label={`Categoria para ${group.label}`} className="max-w-64" />
				<button type="button" className={primaryButtonClass} disabled={disabled || !changed} onClick={() => onApply(ids, categoryId)}>
					{group.count > 1 ? `Aplicar aos ${group.count}` : 'Aplicar'}
				</button>
			</div>
			{open && (
				<table className="w-full border-t border-line text-sm">
					<tbody>
						{group.transactions.map((t) => (
							<tr key={t.id} className={`border-t border-line/60 first:border-t-0 ${t.ignoredAt ? 'text-muted line-through decoration-muted/50' : ''}`}>
								<td className="whitespace-nowrap px-3 py-1.5 pl-12 tabular-nums">{formatDateBR(t.date)}</td>
								<td className="px-2 py-1.5">
									{t.description}
									{t.installmentTotal && <span className="ml-1.5 rounded bg-background px-1.5 text-xs text-muted">{t.installmentNumber}/{t.installmentTotal}</span>}
									{t.ignoredAt && <span className="ml-1.5 rounded bg-background px-1.5 text-xs no-underline">ignorado</span>}
								</td>
								<td className="px-2 py-1.5 text-xs text-muted">{accountName.get(t.accountId)}{t.cardLast4 ? ` · final ${t.cardLast4}` : ''}</td>
								<td className={`px-2 py-1.5 text-right tabular-nums ${signedClass(t.amountCents)}`}>{formatBRL(t.amountCents)}</td>
								<td className="px-3 py-1.5">
									<CategorySelect
										groups={groups}
										value={t.categoryId}
										onChange={(id) => onApply([t.id], id)}
										disabled={disabled}
										label={`Categoria de ${t.description}`}
									/>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</li>
	)
}
