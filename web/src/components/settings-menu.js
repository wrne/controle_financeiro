'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

const ITEMS = [
	{ href: '/contas', label: 'Contas', hint: 'Conta corrente e cartões' },
	{ href: '/categorias', label: 'Categorias', hint: 'Grupos e categorias' },
	{ href: '/faturas', label: 'Faturas', hint: 'Faturas do cartão e importação' },
	{ href: '/regras', label: 'Regras', hint: 'Classificação automática' }
]
const ADMIN_ITEMS = [{ href: '/usuarios', label: 'Usuários', hint: 'Convites de cadastro' }]

/** Botão "Configurações" com os cadastros. Fecha ao escolher, ao clicar fora ou com Esc. */
export function SettingsMenu({ isAdmin = false }) {
	const items = isAdmin ? [...ITEMS, ...ADMIN_ITEMS] : ITEMS
	const [open, setOpen] = useState(false)
	const ref = useRef(null)
	const pathname = usePathname()
	const active = items.some((item) => pathname.startsWith(item.href))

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

	return (
		<div ref={ref} className="relative">
			<button
				type="button"
				onClick={() => setOpen((v) => !v)}
				aria-haspopup="menu"
				aria-expanded={open}
				className={`rounded-md border border-line px-3 py-1 hover:bg-background ${active ? 'text-foreground' : ''}`}
			>
				Configurações <span aria-hidden="true" className="text-xs text-muted">▾</span>
			</button>
			{open && (
				<div role="menu" className="absolute right-0 z-30 mt-1 w-56 rounded-lg border border-line bg-surface p-1 shadow-lg">
					{items.map((item) => (
						<Link
							key={item.href}
							href={item.href}
							role="menuitem"
							onClick={() => setOpen(false)}
							aria-current={pathname.startsWith(item.href) ? 'page' : undefined}
							className="block rounded-md px-3 py-2 hover:bg-background aria-[current=page]:font-medium"
						>
							<span className="block">{item.label}</span>
							<span className="block text-xs text-muted">{item.hint}</span>
						</Link>
					))}
				</div>
			)}
		</div>
	)
}
