'use client'

import { useState, useTransition } from 'react'
import { setMonthClosed } from './actions'

/** Botão "Fechar" / "Reabrir" de um mês, no cabeçalho do Resultado. */
export function MonthCloseButton({ year, month, closed, pendingCount, label }) {
	const [error, setError] = useState(null)
	const [pending, startTransition] = useTransition()

	function toggle() {
		if (closed && !confirm(`Reabrir ${label}? O Resultado do mês volta a usar o orçado.`)) return
		startTransition(async () => {
			const result = await setMonthClosed(year, month, !closed)
			setError(result.ok ? null : result.error)
			if (!result.ok) alert(result.error)
		})
	}

	const title = closed
		? 'Mês fechado: usa o realizado. Clique para reabrir.'
		: pendingCount > 0
			? `${pendingCount} lançamento(s) sem categoria: classifique antes de fechar.`
			: 'Mês aberto: usa o orçado. Clique para fechar e usar o realizado.'

	return (
		<button
			type="button"
			onClick={toggle}
			disabled={pending || (!closed && pendingCount > 0)}
			title={error ?? title}
			className={`rounded px-1.5 py-0.5 text-[11px] font-normal disabled:opacity-40 ${closed ? 'bg-emerald-50 text-emerald-800 hover:opacity-80 dark:bg-emerald-950 dark:text-emerald-200' : 'text-muted hover:bg-background hover:text-foreground'}`}
		>
			{closed ? 'fechado' : pendingCount > 0 ? `${pendingCount} pend.` : 'fechar'}
		</button>
	)
}
