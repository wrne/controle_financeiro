'use client'

import { useMemo, useState, useTransition } from 'react'
import { categoryIndex } from '@/lib/transactions'
import { Notice, inputClass, primaryButtonClass, iconButtonClass } from '@/components/ui'
import { CategorySelect } from '@/components/category-select'
import { createRule, updateRule, deleteRule } from './actions'

const TYPE_LABEL = { EXACT: 'Exata', PREFIX: 'Prefixo' }
const MODE_LABEL = { AUTO: 'Classifica sozinho', SUGGEST: 'Só sugere' }

function Select({ value, onChange, options, label, disabled }) {
	return (
		<select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className={inputClass} disabled={disabled}>
			{Object.entries(options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
		</select>
	)
}

export function RulesManager({ rules, groups }) {
	const [error, setError] = useState(null)
	const [pending, startTransition] = useTransition()
	const [draft, setDraft] = useState({ matchType: 'PREFIX', pattern: '', categoryId: null, mode: 'SUGGEST' })
	const categories = useMemo(() => categoryIndex(groups), [groups])

	const run = (fn) => new Promise((resolve) => {
		startTransition(async () => {
			const result = await fn()
			setError(result?.ok ? null : result?.error ?? 'Não foi possível salvar.')
			resolve(Boolean(result?.ok))
		})
	})

	async function add(e) {
		e.preventDefault()
		if (await run(() => createRule(draft))) setDraft({ ...draft, pattern: '' })
	}

	return (
		<div className={pending ? 'opacity-70 transition-opacity' : ''} aria-busy={pending}>
			{error && <Notice onClose={() => setError(null)}>{error}</Notice>}

			<form onSubmit={add} className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-3 text-sm">
				<Select value={draft.matchType} onChange={(v) => setDraft({ ...draft, matchType: v })} options={TYPE_LABEL} label="Tipo" />
				<input
					value={draft.pattern}
					onChange={(e) => setDraft({ ...draft, pattern: e.target.value })}
					placeholder={draft.matchType === 'PREFIX' ? 'ex.: mercadolivre*' : 'ex.: cafe violeta'}
					aria-label="Padrão"
					maxLength={200}
					className={`${inputClass} min-w-48 flex-1`}
					required
				/>
				<CategorySelect groups={groups} value={draft.categoryId} onChange={(v) => setDraft({ ...draft, categoryId: v })} label="Categoria" allowPending={false} />
				<Select value={draft.mode} onChange={(v) => setDraft({ ...draft, mode: v })} options={MODE_LABEL} label="Modo" />
				<button type="submit" className={primaryButtonClass} disabled={pending || !draft.pattern.trim() || !draft.categoryId}>Criar regra</button>
			</form>

			<div className="overflow-x-auto rounded-xl border border-line bg-surface">
				<table className="w-full text-sm">
					<thead>
						<tr className="border-b border-line text-left text-xs text-muted">
							<th className="px-3 py-2 font-medium">Tipo</th>
							<th className="px-2 py-2 font-medium">Padrão</th>
							<th className="px-2 py-2 font-medium">Categoria</th>
							<th className="px-2 py-2 font-medium">Modo</th>
							<th className="px-2 py-2 text-right font-medium" title="Lançamentos que a regra pega hoje">Lançamentos</th>
							<th className="px-3 py-2" />
						</tr>
					</thead>
					<tbody>
						{rules.map((r) => (
							<tr key={r.id} className="border-t border-line/60">
								<td className="px-3 py-1.5">{TYPE_LABEL[r.matchType]}</td>
								<td className="px-2 py-1.5 font-mono text-xs">{r.pattern}</td>
								<td className="px-2 py-1.5">
									<CategorySelect groups={groups} value={r.categoryId} onChange={(v) => v && run(() => updateRule(r.id, { categoryId: v }))} label={`Categoria da regra ${r.pattern}`} allowPending={false} disabled={pending} />
									{!categories.get(r.categoryId) && <span className="ml-1 text-xs text-muted">categoria removida</span>}
								</td>
								<td className="px-2 py-1.5"><Select value={r.mode} onChange={(v) => run(() => updateRule(r.id, { mode: v }))} options={MODE_LABEL} label={`Modo da regra ${r.pattern}`} disabled={pending} /></td>
								<td className="px-2 py-1.5 text-right tabular-nums">{r.matchCount}</td>
								<td className="px-3 py-1.5 text-right">
									<button type="button" className={iconButtonClass} disabled={pending} onClick={() => { if (confirm(`Excluir a regra "${r.pattern}"?`)) run(() => deleteRule(r.id)) }}>Excluir</button>
								</td>
							</tr>
						))}
						{rules.length === 0 && <tr><td colSpan={6} className="px-3 py-6 text-center text-muted">Nenhuma regra. O histórico já funciona sem elas.</td></tr>}
					</tbody>
				</table>
			</div>
		</div>
	)
}
