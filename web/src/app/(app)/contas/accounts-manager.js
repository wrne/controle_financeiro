'use client'

import { useState, useTransition } from 'react'
import { Notice, inputClass, buttonClass, primaryButtonClass, iconButtonClass } from '@/components/ui'
import { ACCOUNT_TYPE_LABEL } from '@/lib/transactions'
import { createAccount, updateAccount, deleteAccount } from './actions'

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)

function DaySelect({ value, onChange, label }) {
	return (
		<select value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} className={inputClass}>
			{DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
		</select>
	)
}

export function AccountsManager({ accounts }) {
	const [error, setError] = useState(null)
	const [showArchived, setShowArchived] = useState(false)
	const [pending, startTransition] = useTransition()

	const run = (fn) => new Promise((resolve) => {
		startTransition(async () => {
			const result = await fn()
			setError(result?.ok ? null : result?.error ?? 'Não foi possível salvar.')
			resolve(Boolean(result?.ok))
		})
	})

	const visible = accounts.filter((a) => showArchived || !a.archivedAt)
	const archivedCount = accounts.filter((a) => a.archivedAt).length

	return (
		<div className={pending ? 'opacity-70 transition-opacity' : ''} aria-busy={pending}>
			{error && <Notice onClose={() => setError(null)}>{error}</Notice>}

			<div className="mb-4 flex flex-wrap items-center justify-between gap-3">
				<NewAccountForm run={run} />
				{archivedCount > 0 && (
					<label className="flex items-center gap-2 text-sm text-muted">
						<input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
						Mostrar arquivadas ({archivedCount})
					</label>
				)}
			</div>

			<div className="overflow-x-auto rounded-xl border border-line bg-surface">
				<table className="w-full text-sm">
					<thead>
						<tr className="border-b border-line text-left text-xs text-muted">
							<th className="px-3 py-2 font-medium">Nome</th>
							<th className="px-3 py-2 font-medium">Tipo</th>
							<th className="px-3 py-2 font-medium">Fechamento</th>
							<th className="px-3 py-2 font-medium">Vencimento</th>
							<th className="px-3 py-2" />
						</tr>
					</thead>
					<tbody>
						{visible.map((a) => <AccountRow key={a.id} account={a} run={run} />)}
						{visible.length === 0 && (
							<tr><td colSpan={5} className="px-3 py-4 text-muted">Nenhuma conta cadastrada.</td></tr>
						)}
					</tbody>
				</table>
			</div>
		</div>
	)
}

function NewAccountForm({ run }) {
	const [name, setName] = useState('')
	const [type, setType] = useState(1)
	const [closingDay, setClosingDay] = useState(9)
	const [dueDay, setDueDay] = useState(16)

	async function submit(event) {
		event.preventDefault()
		if (await run(() => createAccount({ name, type, closingDay, dueDay }))) setName('')
	}

	return (
		<form onSubmit={submit} className="flex flex-wrap items-center gap-2">
			<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nova conta" maxLength={40} required aria-label="Nome da nova conta" className={inputClass} />
			<select value={type} onChange={(e) => setType(Number(e.target.value))} aria-label="Tipo" className={inputClass}>
				<option value={1}>{ACCOUNT_TYPE_LABEL[1]}</option>
				<option value={2}>{ACCOUNT_TYPE_LABEL[2]}</option>
			</select>
			{type === 2 && (
				<>
					<span className="text-sm text-muted">fecha dia</span>
					<DaySelect value={closingDay} onChange={setClosingDay} label="Dia de fechamento" />
					<span className="text-sm text-muted">vence dia</span>
					<DaySelect value={dueDay} onChange={setDueDay} label="Dia de vencimento" />
				</>
			)}
			<button type="submit" className={primaryButtonClass} disabled={type === 2 && closingDay === dueDay}>Adicionar</button>
		</form>
	)
}

function AccountRow({ account, run }) {
	const [editing, setEditing] = useState(false)
	const [name, setName] = useState(account.name)
	const [closingDay, setClosingDay] = useState(account.closingDay ?? 9)
	const [dueDay, setDueDay] = useState(account.dueDay ?? 16)
	const isCard = account.type === 2
	const archived = Boolean(account.archivedAt)

	async function save(event) {
		event.preventDefault()
		const changes = {}
		if (name.trim() !== account.name) changes.name = name
		if (isCard && closingDay !== account.closingDay) changes.closingDay = closingDay
		if (isCard && dueDay !== account.dueDay) changes.dueDay = dueDay
		if (!Object.keys(changes).length || await run(() => updateAccount(account.id, changes))) setEditing(false)
	}

	function cancel() {
		setName(account.name)
		setClosingDay(account.closingDay ?? 9)
		setDueDay(account.dueDay ?? 16)
		setEditing(false)
	}

	if (editing) {
		return (
			<tr className="border-t border-line/60">
				<td className="px-3 py-1.5" colSpan={5}>
					<form onSubmit={save} className="flex flex-wrap items-center gap-2">
						<input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required aria-label="Nome da conta" className={inputClass} autoFocus />
						<span className="text-muted">{ACCOUNT_TYPE_LABEL[account.type]}</span>
						{isCard && (
							<>
								<span className="text-muted">fecha dia</span>
								<DaySelect value={closingDay} onChange={setClosingDay} label="Dia de fechamento" />
								<span className="text-muted">vence dia</span>
								<DaySelect value={dueDay} onChange={setDueDay} label="Dia de vencimento" />
							</>
						)}
						<button type="submit" className={primaryButtonClass} disabled={isCard && closingDay === dueDay}>Salvar</button>
						<button type="button" onClick={cancel} className={buttonClass}>Cancelar</button>
						{isCard && <span className="text-xs text-muted">Os dias novos valem para as faturas criadas daqui em diante.</span>}
					</form>
				</td>
			</tr>
		)
	}

	return (
		<tr className={`border-t border-line/60 ${archived ? 'text-muted' : ''}`}>
			<td className="px-3 py-1.5">
				{account.name}
				{archived && <span className="ml-2 rounded bg-background px-1.5 py-0.5 text-xs">arquivada</span>}
			</td>
			<td className="px-3 py-1.5">{ACCOUNT_TYPE_LABEL[account.type]}</td>
			<td className="px-3 py-1.5 tabular-nums">{isCard ? `dia ${account.closingDay}` : '—'}</td>
			<td className="px-3 py-1.5 tabular-nums">{isCard ? `dia ${account.dueDay}` : '—'}</td>
			<td className="px-3 py-1.5 text-right whitespace-nowrap">
				<button type="button" onClick={() => setEditing(true)} className={iconButtonClass}>Editar</button>
				<button type="button" onClick={() => run(() => updateAccount(account.id, { archived: !archived }))} className={iconButtonClass}>
					{archived ? 'Desarquivar' : 'Arquivar'}
				</button>
				<button
					type="button"
					onClick={() => { if (confirm(`Excluir a conta "${account.name}"?`)) run(() => deleteAccount(account.id)) }}
					className={`${iconButtonClass} hover:text-red-600`}
				>
					Excluir
				</button>
			</td>
		</tr>
	)
}
