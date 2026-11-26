'use client'

import { categoryOptions } from '@/lib/transactions'
import { inputClass } from '@/components/ui'

const PENDING = ''

/** Seletor de categoria agrupado; vazio = sem categoria (pendente). */
export function CategorySelect({ groups, value, onChange, disabled, label, allowPending = true, className = '' }) {
	const options = categoryOptions(groups, value)
	return (
		<select
			value={value ?? PENDING}
			onChange={(e) => onChange(e.target.value || null)}
			disabled={disabled}
			aria-label={label}
			className={`${inputClass} ${value ? '' : 'text-amber-700 dark:text-amber-400'} ${className}`}
		>
			{allowPending && <option value={PENDING}>Sem categoria (pendente)</option>}
			{options.map((g) => (
				<optgroup key={g.id} label={`${g.name}${g.kind === 'RECEITA' ? ' (receita)' : ''}`}>
					{g.categories.map((c) => <option key={c.id} value={c.id}>{c.name}{c.archived ? ' (arquivada)' : ''}</option>)}
				</optgroup>
			))}
		</select>
	)
}
