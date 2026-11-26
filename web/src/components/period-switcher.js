'use client'

// Seletores de mês e de ano: ‹ anterior | rótulo (abre uma grade para ir direto a um mês/ano) | próximo ›.
// Também guardam o período escolhido (cookie fin_periodo) para as outras telas abrirem no mesmo mês.

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { MONTH_SHORT, MONTH_LONG, shiftMonth } from '@/lib/dates'
import { PERIOD_COOKIE, PERIOD_COOKIE_MAX_AGE, formatPeriodCookie } from '@/lib/period'

const arrowClass = 'rounded px-1.5 py-0.5 text-xs text-muted hover:bg-background hover:text-foreground'
const cellClass = 'rounded-md px-2 py-1.5 text-center text-sm hover:bg-background'

function useRememberPeriod(year, month) {
	useEffect(() => {
		document.cookie = `${PERIOD_COOKIE}=${formatPeriodCookie(year, month)}; path=/; max-age=${PERIOD_COOKIE_MAX_AGE}; samesite=lax`
	}, [year, month])
}

/** Popover simples: fecha ao clicar fora, com Esc ou ao escolher. */
function usePopover() {
	const [open, setOpen] = useState(false)
	const ref = useRef(null)
	useEffect(() => {
		if (!open) return
		const onPointer = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
		const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
		document.addEventListener('pointerdown', onPointer)
		document.addEventListener('keydown', onKey)
		return () => {
			document.removeEventListener('pointerdown', onPointer)
			document.removeEventListener('keydown', onKey)
		}
	}, [open])
	return { open, setOpen, ref }
}

function hrefFor(basePath, params, values) {
	return `${basePath}?${new URLSearchParams({ ...params, ...values })}`
}

/**
 * @param {{ basePath: string, year: number, month: number, params?: object, current: { year: number, month: number } }} props
 *   params: outros parâmetros da URL a preservar (filtros); current: mês atual, para o atalho "Mês atual"
 */
export function MonthSwitcher({ basePath, year, month, params = {}, current }) {
	useRememberPeriod(year, month)
	const { open, setOpen, ref } = usePopover()
	const [pickerYear, setPickerYear] = useState(year)
	const href = (y, m) => hrefFor(basePath, params, { ano: String(y), mes: String(m) })
	const prev = shiftMonth(year, month, -1)
	const next = shiftMonth(year, month, 1)

	return (
		<div ref={ref} className="relative flex items-center gap-1 text-sm">
			<Link href={href(prev.year, prev.month)} className={arrowClass} aria-label="Mês anterior">‹</Link>
			<button
				type="button"
				onClick={() => { setPickerYear(year); setOpen((v) => !v) }}
				aria-haspopup="dialog"
				aria-expanded={open}
				className="min-w-36 rounded-md px-2 py-0.5 text-center hover:bg-background"
				title="Escolher o mês"
			>
				<span className="capitalize">{MONTH_LONG[month - 1]}</span> de {year} <span aria-hidden="true" className="text-xs text-muted">▾</span>
			</button>
			<Link href={href(next.year, next.month)} className={arrowClass} aria-label="Próximo mês">›</Link>

			{open && (
				<div role="dialog" aria-label="Escolher o mês" className="absolute right-0 top-full z-30 mt-1 w-64 rounded-lg border border-line bg-surface p-2 shadow-lg">
					<div className="mb-2 flex items-center justify-between">
						<button type="button" className={arrowClass} onClick={() => setPickerYear((y) => y - 1)} aria-label="Ano anterior">‹</button>
						<span className="font-medium tabular-nums">{pickerYear}</span>
						<button type="button" className={arrowClass} onClick={() => setPickerYear((y) => y + 1)} aria-label="Próximo ano">›</button>
					</div>
					<div className="grid grid-cols-4 gap-1">
						{MONTH_SHORT.map((label, i) => {
							const m = i + 1
							const selected = pickerYear === year && m === month
							const isCurrent = current && pickerYear === current.year && m === current.month
							return (
								<Link
									key={label}
									href={href(pickerYear, m)}
									onClick={() => setOpen(false)}
									aria-current={selected ? 'date' : undefined}
									className={`${cellClass} ${selected ? 'bg-accent text-white hover:bg-accent' : ''} ${isCurrent && !selected ? 'font-semibold text-accent' : ''}`}
								>
									{label}
								</Link>
							)
						})}
					</div>
					{current && (
						<Link href={href(current.year, current.month)} onClick={() => setOpen(false)} className="mt-2 block rounded-md px-2 py-1 text-center text-xs text-muted hover:bg-background">
							Ir para o mês atual
						</Link>
					)}
				</div>
			)}
		</div>
	)
}

/**
 * @param {{ basePath: string, year: number, month: number, params?: object, currentYear: number }} props
 *   month: mês guardado junto (para as telas de mês abrirem nele)
 */
export function YearSwitcher({ basePath, year, month, params = {}, currentYear }) {
	useRememberPeriod(year, month)
	const { open, setOpen, ref } = usePopover()
	const [start, setStart] = useState(year - 4)
	const href = (y) => hrefFor(basePath, params, { ano: String(y) })
	const years = Array.from({ length: 9 }, (_, i) => start + i).filter((y) => y >= 2000 && y <= 2100)

	return (
		<div ref={ref} className="relative flex items-center gap-1 text-sm">
			<Link href={href(year - 1)} className={arrowClass} aria-label="Ano anterior">‹</Link>
			<button
				type="button"
				onClick={() => { setStart(year - 4); setOpen((v) => !v) }}
				aria-haspopup="dialog"
				aria-expanded={open}
				className="min-w-16 rounded-md px-2 py-0.5 text-center font-medium tabular-nums hover:bg-background"
				title="Escolher o ano"
			>
				{year} <span aria-hidden="true" className="text-xs font-normal text-muted">▾</span>
			</button>
			<Link href={href(year + 1)} className={arrowClass} aria-label="Próximo ano">›</Link>

			{open && (
				<div role="dialog" aria-label="Escolher o ano" className="absolute right-0 top-full z-30 mt-1 w-56 rounded-lg border border-line bg-surface p-2 shadow-lg">
					<div className="mb-2 flex items-center justify-between">
						<button type="button" className={arrowClass} onClick={() => setStart((s) => s - 9)} aria-label="Anos anteriores">‹</button>
						<span className="text-xs text-muted">{years[0]} a {years.at(-1)}</span>
						<button type="button" className={arrowClass} onClick={() => setStart((s) => s + 9)} aria-label="Próximos anos">›</button>
					</div>
					<div className="grid grid-cols-3 gap-1">
						{years.map((y) => (
							<Link
								key={y}
								href={href(y)}
								onClick={() => setOpen(false)}
								aria-current={y === year ? 'date' : undefined}
								className={`${cellClass} tabular-nums ${y === year ? 'bg-accent text-white hover:bg-accent' : ''} ${y === currentYear && y !== year ? 'font-semibold text-accent' : ''}`}
							>
								{y}
							</Link>
						))}
					</div>
					{currentYear && (
						<Link href={href(currentYear)} onClick={() => setOpen(false)} className="mt-2 block rounded-md px-2 py-1 text-center text-xs text-muted hover:bg-background">
							Ir para o ano atual
						</Link>
					)}
				</div>
			)}
		</div>
	)
}
