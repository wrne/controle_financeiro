'use client'

import { useMemo, useState } from 'react'
import { formatBRL } from '@/lib/money'
import { formatDateBR } from '@/lib/dates'
import { groupBySameKey, isAuto, suggestionLabel } from '@/lib/transactions'
import { primaryButtonClass, iconButtonClass, signedClass } from '@/components/ui'
import { CategorySelect } from '@/components/category-select'
import { categorizeTransactions } from './actions'
import { createRule } from '../regras/actions'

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
					onApply={(ids, categoryId, always) => run(async () => {
						const result = await categorizeTransactions(ids, categoryId)
						if (!result.ok || !always) return result
						// "Sempre usar": regra exata que classifica sozinho as próximas com esta descrição.
						return createRule({ matchType: 'EXACT', pattern: g.key, categoryId, mode: 'AUTO' })
					})}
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
	const suggestion = group.transactions.find((t) => t.suggestion)?.suggestion ?? null
	const autoCount = group.transactions.filter(isAuto).length
	const [categoryId, setCategoryId] = useState(single ?? suggestion?.categoryId ?? null)
	const [always, setAlways] = useState(false)
	const [open, setOpen] = useState(false)
	const ids = group.transactions.map((t) => t.id)
	const sameCategory = single !== null && single === categoryId
	// Aplicar também confirma os automáticos (passam a contar como classificação sua).
	const canApply = categoryId !== null && (!sameCategory || autoCount > 0 || always)
	const hint = suggestionLabel(group.pendingCount > 0 ? suggestion : null, categories)

	return (
		<li className={`rounded-xl border bg-surface ${group.pendingCount > 0 ? 'border-amber-300 dark:border-amber-800' : 'border-line'}`}>
			<div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
				<button type="button" onClick={() => setOpen(!open)} className={iconButtonClass} aria-expanded={open} aria-label={open ? 'Fechar o grupo' : 'Abrir o grupo'}>
					{open ? '▾' : '▸'}
				</button>
				<div className="min-w-48 flex-1">
					<div className="font-medium">{group.label}</div>
					<div className="text-xs text-muted">
						{group.count} lançamento(s) · <CategoryStatus group={group} categories={categories} />
						{autoCount > 0 && <span className="ml-1 rounded bg-sky-50 px-1.5 text-sky-800 dark:bg-sky-950 dark:text-sky-200">{autoCount} automático(s)</span>}
						{hint && <span className="ml-1">· sugestão: {hint}</span>}
					</div>
				</div>
				<span className={`tabular-nums ${signedClass(group.totalCents)}`}>{formatBRL(group.totalCents)}</span>
				<CategorySelect groups={groups} value={categoryId} onChange={setCategoryId} label={`Categoria para ${group.label}`} className="max-w-64" />
				<label className="flex items-center gap-1 text-xs text-muted" title="Cria uma regra: as próximas com esta descrição são classificadas sozinhas">
					<input type="checkbox" checked={always} onChange={(e) => setAlways(e.target.checked)} disabled={disabled} />
					sempre
				</label>
				<button type="button" className={primaryButtonClass} disabled={disabled || !canApply} onClick={() => onApply(ids, categoryId, always)}>
					{sameCategory && autoCount > 0 && !always ? 'Confirmar' : group.count > 1 ? `Aplicar aos ${group.count}` : 'Aplicar'}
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
