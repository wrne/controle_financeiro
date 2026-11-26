'use client'

import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { formatCents, formatBRL } from '@/lib/money'
import { formatDateBR } from '@/lib/dates'
import { categoryIndex, reimbursableCents, listTotals, toSignedCents, sameKey, isAuto, suggestionLabel } from '@/lib/transactions'
import { CategorySelect } from '@/components/category-select'
import { Notice, inputClass, buttonClass, primaryButtonClass, iconButtonClass, signedClass } from '@/components/ui'
import { MoneyInput } from '@/components/money-input'
import { Modal } from '@/components/modal'
import { GroupedView } from './grouped-view'
import { createTransaction, updateTransaction, deleteTransaction, categorizeTransactions, autoCategorize } from './actions'

export function TransactionsView({ transactions, accounts, groups, year, month, accountId, filter, view, pendingCount, autoCount, today }) {
	const router = useRouter()
	const [error, setError] = useState(null)
	const [info, setInfo] = useState(null)
	const [selected, setSelected] = useState(() => new Set())
	const [bulkCategory, setBulkCategory] = useState(null)
	const [dialog, setDialog] = useState(null) // { mode: 'create' | 'edit' | 'reimburse', tx? }
	const [pending, startTransition] = useTransition()

	const accountById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts])
	const categories = useMemo(() => categoryIndex(groups), [groups])
	const txById = useMemo(() => new Map(transactions.map((t) => [t.id, t])), [transactions])
	const checking = accounts.filter((a) => a.type === 1 && !a.archivedAt)
	const totals = listTotals(transactions, categories)
	const selectable = transactions.filter((t) => !t.reimbursesId)

	const run = (fn) => new Promise((resolve) => {
		startTransition(async () => {
			const result = await fn()
			setError(result?.ok ? null : result?.error ?? 'Não foi possível salvar.')
			resolve(Boolean(result?.ok))
		})
	})

	function navigate(changes) {
		const search = new URLSearchParams({ ano: String(year), mes: String(month) })
		const next = { conta: accountId, filtro: filter, visao: view === 'agrupado' ? view : null, ...changes }
		if (next.conta) search.set('conta', next.conta)
		if (next.filtro) search.set('filtro', next.filtro)
		if (next.visao) search.set('visao', next.visao)
		router.push(`/lancamentos?${search}`)
	}

	function toggle(id) {
		setSelected((prev) => {
			const next = new Set(prev)
			if (next.has(id)) next.delete(id)
			else next.add(id)
			return next
		})
	}

	// Seleciona todos os lançamentos da lista com a mesma descrição normalizada (sem reembolsos).
	function selectSameDescription(tx) {
		const key = sameKey(tx)
		setSelected(new Set(selectable.filter((t) => sameKey(t) === key).map((t) => t.id)))
	}

	function runAuto() {
		startTransition(async () => {
			const result = await autoCategorize(year, month)
			if (!result.ok) return setError(result.error)
			setError(null)
			const r = result.data
			setInfo(r.applied
				? `${r.applied} lançamento(s) classificado(s) pelo histórico (veja em Automáticos). ${r.suggested} com sugestão e ${r.none} sem histórico continuam pendentes.`
				: `Nenhum pendente com histórico suficiente para classificar sozinho. ${r.suggested} têm sugestão.`)
		})
	}

	async function applyBulk() {
		if (await run(() => categorizeTransactions([...selected], bulkCategory))) setSelected(new Set())
	}

	const defaultDate = today.startsWith(`${year}-${String(month).padStart(2, '0')}`) ? today : `${year}-${String(month).padStart(2, '0')}-01`
	const allSelected = selectable.length > 0 && selectable.every((t) => selected.has(t.id))

	return (
		<div className={pending ? 'opacity-70 transition-opacity' : ''} aria-busy={pending}>
			{error && <Notice onClose={() => setError(null)}>{error}</Notice>}
			{info && <Notice kind="success" onClose={() => setInfo(null)}>{info}</Notice>}

			<div className="mb-3 flex flex-wrap items-center gap-2">
				<button
					type="button"
					onClick={() => setDialog({ mode: 'create' })}
					className={primaryButtonClass}
					disabled={checking.length === 0}
					title={checking.length === 0 ? 'Cadastre uma conta corrente em Contas' : undefined}
				>
					Novo lançamento
				</button>
				<select value={accountId ?? ''} onChange={(e) => navigate({ conta: e.target.value || null })} aria-label="Conta" className={inputClass}>
					<option value="">Todas as contas</option>
					{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}{a.archivedAt ? ' (arquivada)' : ''}</option>)}
				</select>
				<div className="flex rounded-lg border border-line bg-surface p-0.5 text-sm">
					{[[null, 'Todos'], ['pendentes', 'Pendentes'], ['automaticos', 'Automáticos'], ['ignorados', 'Ignorados']].map(([value, label]) => (
						<button
							key={label}
							type="button"
							onClick={() => navigate({ filtro: value })}
							className={`rounded-md px-3 py-1 ${filter === value ? 'bg-accent text-white' : 'text-muted hover:text-foreground'}`}
						>
							{label}
							{value === 'pendentes' && pendingCount > 0 && (
								<span className={`ml-1.5 rounded-full px-1.5 text-xs ${filter === value ? 'bg-white/25' : 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-100'}`}>{pendingCount}</span>
							)}
							{value === 'automaticos' && autoCount > 0 && (
								<span className={`ml-1.5 rounded-full px-1.5 text-xs ${filter === value ? 'bg-white/25' : 'bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-100'}`} title="Classificados sozinhos, ainda não confirmados">{autoCount}</span>
							)}
						</button>
					))}
				</div>
				<div className="flex rounded-lg border border-line bg-surface p-0.5 text-sm" aria-label="Visão">
					{[['lista', 'Lista'], ['agrupado', 'Agrupado']].map(([value, label]) => (
						<button
							key={value}
							type="button"
							onClick={() => navigate({ visao: value === 'agrupado' ? value : null })}
							aria-pressed={view === value}
							className={`rounded-md px-3 py-1 ${view === value ? 'bg-accent text-white' : 'text-muted hover:text-foreground'}`}
							title={value === 'agrupado' ? 'Junta os lançamentos de mesma descrição para classificar todos de uma vez' : undefined}
						>
							{label}
						</button>
					))}
				</div>
				{pendingCount > 0 && (
					<button type="button" className={buttonClass} onClick={runAuto} disabled={pending} title="Classifica sozinho as descrições que você já classificou 2 vezes ou mais, sempre na mesma categoria (e as regras que classificam)">
						Classificar pelo histórico
					</button>
				)}
				{checking.length === 0 && <span className="text-sm text-muted">Cadastre uma conta corrente em <Link href="/contas" className="underline">Contas</Link> para lançar.</span>}
			</div>

			{view === 'agrupado' && (
				<>
					<div className="mb-3 flex flex-wrap justify-end gap-x-5 gap-y-1 text-sm text-muted"><TotalsLine count={transactions.length} totals={totals} /></div>
					<GroupedView transactions={transactions} accounts={accounts} groups={groups} categories={categories} run={run} disabled={pending} filter={filter} />
				</>
			)}

			{view !== 'agrupado' && selected.size > 0 && (
				<div className="sticky top-0 z-20 mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-accent/40 bg-surface px-3 py-2 text-sm shadow-sm">
					<span className="font-medium">{selected.size} selecionado(s)</span>
					<CategorySelect groups={groups} value={bulkCategory} onChange={setBulkCategory} label="Categoria para os selecionados" />
					<button type="button" onClick={applyBulk} className={primaryButtonClass}>Aplicar</button>
					<button type="button" onClick={() => setSelected(new Set())} className={buttonClass}>Limpar seleção</button>
				</div>
			)}

			{view !== 'agrupado' && <div className="overflow-x-auto rounded-xl border border-line bg-surface">
				<table className="w-full text-sm">
					<thead>
						<tr className="border-b border-line text-left text-xs text-muted">
							<th className="w-8 px-3 py-2">
								<input
									type="checkbox"
									checked={allSelected}
									onChange={() => setSelected(allSelected ? new Set() : new Set(selectable.map((t) => t.id)))}
									aria-label="Selecionar todos"
									disabled={selectable.length === 0}
								/>
							</th>
							<th className="px-2 py-2 font-medium">Data</th>
							<th className="px-2 py-2 font-medium">Descrição</th>
							<th className="px-2 py-2 font-medium">Conta</th>
							<th className="px-2 py-2 font-medium">Categoria</th>
							<th className="px-2 py-2 text-right font-medium">Valor</th>
							<th className="px-2 py-2" />
						</tr>
					</thead>
					<tbody>
						{transactions.map((t) => (
							<TransactionRow
								key={t.id}
								tx={t}
								original={t.reimbursesId ? txById.get(t.reimbursesId) : null}
								account={accountById.get(t.accountId)}
								category={t.categoryId ? categories.get(t.categoryId) : null}
								suggestion={suggestionLabel(t.suggestion, categories)}
								groups={groups}
								selected={selected.has(t.id)}
								onToggle={() => toggle(t.id)}
								onSelectSame={() => selectSameDescription(t)}
								onCategory={(categoryId) => run(() => categorizeTransactions([t.id], categoryId))}
								onEdit={() => setDialog({ mode: 'edit', tx: t })}
								onReimburse={() => setDialog({ mode: 'reimburse', tx: t })}
								onIgnore={() => run(() => updateTransaction(t.id, { ignored: !t.ignoredAt }))}
								onDelete={() => { if (confirm(`Excluir "${t.description}"?`)) run(() => deleteTransaction(t.id)) }}
							/>
						))}
						{transactions.length === 0 && (
							<tr><td colSpan={7} className="px-3 py-6 text-center text-muted">Nenhum lançamento neste mês{filter ? ' com esse filtro' : ''}.</td></tr>
						)}
					</tbody>
					{transactions.length > 0 && (
						<tfoot>
							<tr className="border-t border-line text-sm">
								<td colSpan={7} className="px-3 py-2">
									<div className="flex flex-wrap items-center justify-end gap-x-5 gap-y-1 text-muted">
										<TotalsLine count={transactions.length} totals={totals} />
									</div>
								</td>
							</tr>
						</tfoot>
					)}
				</table>
			</div>}

			{dialog && (
				<TransactionDialog
					dialog={dialog}
					groups={groups}
					checking={checking}
					defaultDate={defaultDate}
					onClose={() => setDialog(null)}
					run={run}
				/>
			)}
		</div>
	)
}

/** Contagem e totais da lista, separados pelo tipo da categoria (ignorados ficam fora). */
function TotalsLine({ count, totals }) {
	return (
		<>
			<span>{count} lançamento(s)</span>
			<span title="Categorias de despesa, não ignorados (estornos e reembolsos abatem)">
				Despesas <span className="font-medium text-foreground tabular-nums">{formatBRL(totals.expenseCents)}</span>
			</span>
			<span title="Categorias de receita, não ignorados">
				Receitas <span className="font-medium text-foreground tabular-nums">{formatBRL(totals.revenueCents)}</span>
			</span>
			{totals.pendingCount > 0 && (
				<span className="text-amber-700 dark:text-amber-400" title="Sem categoria: ainda fora do realizado">
					{totals.pendingCount} pendente(s), <span className="tabular-nums">{formatBRL(totals.pendingCents)}</span>
				</span>
			)}
		</>
	)
}

function TransactionRow({ tx, original, account, category, suggestion, groups, selected, onToggle, onSelectSame, onCategory, onEdit, onReimburse, onIgnore, onDelete }) {
	const ignored = Boolean(tx.ignoredAt)
	const isReimbursement = Boolean(tx.reimbursesId)
	const canReimburse = !ignored && reimbursableCents(tx) > 0 && Boolean(tx.categoryId)

	return (
		<tr className={`border-t border-line/60 align-top ${ignored ? 'text-muted line-through decoration-muted/50' : ''} ${selected ? 'bg-accent/5' : ''}`}>
			<td className="px-3 py-1.5">
				{!isReimbursement && <input type="checkbox" checked={selected} onChange={onToggle} aria-label={`Selecionar ${tx.description}`} />}
			</td>
			<td className="whitespace-nowrap px-2 py-1.5 tabular-nums">{formatDateBR(tx.date)}</td>
			<td className="px-2 py-1.5">
				<div className="flex flex-wrap items-center gap-1.5">
					<span>{tx.description}</span>
					{tx.installmentTotal && <span className="rounded bg-background px-1.5 text-xs text-muted">{tx.installmentNumber}/{tx.installmentTotal}</span>}
					{tx.cardLast4 && <span className="rounded bg-background px-1.5 text-xs text-muted">final {tx.cardLast4}</span>}
					{isReimbursement && (
						<span className="rounded bg-emerald-50 px-1.5 text-xs text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" title={original ? `Reembolso de: ${original.description}` : 'Reembolso de uma despesa de outro mês'}>
							reembolso{original ? ` de ${original.description}` : ''}
						</span>
					)}
					{tx.reimbursedCents > 0 && (
						<span className="rounded bg-emerald-50 px-1.5 text-xs text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
							{tx.reimbursedCents >= tx.amountCents ? 'reembolsada' : `reembolsado ${formatBRL(tx.reimbursedCents)}`}
						</span>
					)}
					{ignored && <span className="rounded bg-background px-1.5 text-xs no-underline">ignorado</span>}
				</div>
				{tx.note && <p className="mt-0.5 text-xs text-muted">💬 {tx.note}</p>}
			</td>
			<td className="whitespace-nowrap px-2 py-1.5 text-muted">{account?.name ?? '—'}</td>
			<td className="px-2 py-1.5">
				{isReimbursement
					? <span className="text-muted" title="O reembolso usa a categoria da despesa">{category ? category.name : '—'}</span>
					: <CategorySelect groups={groups} value={tx.categoryId} onChange={onCategory} label={`Categoria de ${tx.description}`} className="max-w-56 py-1" />}
				{!isReimbursement && isAuto(tx) && (
					<div className="mt-0.5 text-xs">
						<span className="rounded bg-sky-50 px-1.5 text-sky-800 dark:bg-sky-950 dark:text-sky-200" title={tx.categorySource === 'RULE' ? 'Classificado por regra' : 'Classificado pelo histórico'}>
							auto{tx.categorySource === 'RULE' ? ' · regra' : ''}
						</span>
						<button type="button" onClick={() => onCategory(tx.categoryId)} className="ml-1 text-muted underline hover:text-foreground">confirmar</button>
					</div>
				)}
				{!isReimbursement && !tx.categoryId && suggestion && !ignored && (
					<button type="button" onClick={() => onCategory(tx.suggestion.categoryId)} className="mt-0.5 block text-left text-xs text-muted hover:text-foreground" title="Usar a sugestão">
						sugestão: <span className="underline">{suggestion}</span>
					</button>
				)}
			</td>
			<td className={`whitespace-nowrap px-2 py-1.5 text-right tabular-nums ${signedClass(tx.amountCents)}`}>
				{formatCents(tx.amountCents)}
				{category?.kind === 'RECEITA' && <span className="ml-1 text-xs text-emerald-700 dark:text-emerald-400" title="Receita">↑</span>}
			</td>
			<td className="whitespace-nowrap px-2 py-1.5 text-right">
				<button type="button" onClick={onEdit} className={iconButtonClass}>Editar</button>
				{!isReimbursement && <button type="button" onClick={onSelectSame} className={iconButtonClass} title="Selecionar todos com a mesma descrição">Iguais</button>}
				{canReimburse && <button type="button" onClick={onReimburse} className={iconButtonClass} title="Lançar um reembolso desta despesa">Reembolso</button>}
				<button type="button" onClick={onIgnore} className={iconButtonClass}>{ignored ? 'Considerar' : 'Ignorar'}</button>
				{tx.source === 'MANUAL' && <button type="button" onClick={onDelete} className={`${iconButtonClass} hover:text-red-600`}>Excluir</button>}
			</td>
		</tr>
	)
}

/** Formulário de novo lançamento, edição ou reembolso. */
function TransactionDialog({ dialog, groups, checking, defaultDate, onClose, run }) {
	const { mode, tx } = dialog
	const isReimbursement = mode === 'reimburse' || Boolean(tx?.reimbursesId)
	const imported = tx?.source === 'IMPORT'
	const maxReimburse = mode === 'reimburse' ? reimbursableCents(tx) : null

	const [date, setDate] = useState(mode === 'edit' ? tx.date : defaultDate)
	const [description, setDescription] = useState(mode === 'edit' ? tx.description : mode === 'reimburse' ? `Reembolso: ${tx.description}`.slice(0, 200) : '')
	const [cents, setCents] = useState(mode === 'edit' ? Math.abs(tx.amountCents) : mode === 'reimburse' ? maxReimburse : null)
	const [credit, setCredit] = useState(mode === 'edit' ? tx.amountCents < 0 : false)
	const [accountId, setAccountId] = useState(checking[0]?.id ?? '')
	const [categoryId, setCategoryId] = useState(mode === 'edit' ? tx.categoryId : null)
	const [note, setNote] = useState(mode === 'edit' ? tx.note ?? '' : '')

	const signed = toSignedCents(cents, isReimbursement || credit)
	const title = mode === 'create' ? 'Novo lançamento' : mode === 'reimburse' ? 'Reembolso' : 'Editar lançamento'

	async function submit(event) {
		event.preventDefault()
		if (signed === null) return
		let ok
		if (mode === 'edit') {
			const changes = {}
			if (!imported) {
				if (date !== tx.date) changes.date = date
				if (description.trim() !== tx.description) changes.description = description
				if (signed !== tx.amountCents) changes.amountCents = signed
			}
			if (!tx.reimbursesId && categoryId !== tx.categoryId) changes.categoryId = categoryId
			if ((note.trim() || null) !== tx.note) changes.note = note
			ok = Object.keys(changes).length === 0 || await run(() => updateTransaction(tx.id, changes))
		} else {
			ok = await run(() => createTransaction({
				date, description, amountCents: signed, accountId, note,
				...(mode === 'reimburse' ? { reimbursesId: tx.id } : { categoryId })
			}))
		}
		if (ok) onClose()
	}

	return (
		<Modal title={title} onClose={onClose} wide>
			<form onSubmit={submit} className="flex flex-col gap-3 text-sm">
				{mode === 'reimburse' && (
					<p className="rounded-md bg-background px-3 py-2 text-muted">
						Despesa: <span className="text-foreground">{tx.description}</span> ({formatBRL(tx.amountCents)}, em {formatDateBR(tx.date)}).
						Pode reembolsar até {formatBRL(maxReimburse)}. O reembolso abate a mesma categoria, no mês em que o dinheiro entra.
					</p>
				)}
				{imported && <p className="text-muted">Importado da fatura: data, descrição e valor vêm do arquivo.</p>}

				<div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
					<label className="flex flex-col gap-1">
						<span className="text-xs text-muted">Data</span>
						<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required disabled={imported} className={inputClass} />
					</label>
					<label className="flex flex-col gap-1">
						<span className="text-xs text-muted">Descrição</span>
						<input value={description} onChange={(e) => setDescription(e.target.value)} required maxLength={200} disabled={imported} className={inputClass} autoFocus={mode !== 'edit'} />
					</label>
				</div>

				<div className="grid items-end gap-3 sm:grid-cols-[10rem_1fr]">
					<label className="flex flex-col gap-1">
						<span className="text-xs text-muted">Valor</span>
						<MoneyInput defaultCents={cents} onChangeCents={setCents} label="Valor" disabled={imported} required />
					</label>
					{isReimbursement
						? <span className="pb-2 text-muted">Entra como abatimento (valor negativo).</span>
						: (
							<label className="flex items-center gap-2 pb-2">
								<input type="checkbox" checked={credit} onChange={(e) => setCredit(e.target.checked)} disabled={imported} />
								Abatimento (estorno ou crédito: diminui o realizado da categoria)
							</label>
						)}
				</div>

				{mode !== 'edit' && (
					<label className="flex flex-col gap-1">
						<span className="text-xs text-muted">Conta</span>
						<select value={accountId} onChange={(e) => setAccountId(e.target.value)} required className={inputClass}>
							{checking.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
						</select>
					</label>
				)}

				{!isReimbursement && (
					<label className="flex flex-col gap-1">
						<span className="text-xs text-muted">Categoria</span>
						<CategorySelect groups={groups} value={categoryId} onChange={setCategoryId} label="Categoria" />
						<span className="text-xs text-muted">Receita (salário, rendimentos) usa uma categoria de grupo de receita, com valor positivo.</span>
					</label>
				)}

				<label className="flex flex-col gap-1">
					<span className="text-xs text-muted">Observação</span>
					<textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} className={inputClass} placeholder="Opcional" />
				</label>

				{maxReimburse !== null && signed !== null && -signed > maxReimburse && (
					<p className="text-red-600">O valor passa do que falta reembolsar ({formatBRL(maxReimburse)}).</p>
				)}

				<div className="flex justify-end gap-2">
					<button type="button" onClick={onClose} className={buttonClass}>Cancelar</button>
					<button type="submit" className={primaryButtonClass} disabled={signed === null || (maxReimburse !== null && -signed > maxReimburse)}>Salvar</button>
				</div>
			</form>
		</Modal>
	)
}
