'use client'

import { useEffect, useRef } from 'react'

/**
 * Caixa de diálogo nativa (fica por cima de tudo). Abre ao montar; Esc ou "Cancelar" chamam onClose.
 * Sem close() na limpeza do efeito: no modo de desenvolvimento o React monta, desmonta e remonta
 * (StrictMode), e o close() dispararia o evento "close", fechando a caixa logo depois de abrir.
 */
export function Modal({ title, onClose, children, wide = false }) {
	const ref = useRef(null)

	useEffect(() => {
		const dialog = ref.current
		if (dialog && !dialog.open) dialog.showModal()
	}, [])

	return (
		<dialog
			ref={ref}
			onClose={onClose}
			onCancel={(e) => { e.preventDefault(); onClose() }}
			className={`m-auto ${wide ? 'w-[min(36rem,calc(100vw-2rem))]' : 'w-[min(28rem,calc(100vw-2rem))]'} rounded-xl border border-line bg-surface p-0 text-foreground shadow-xl backdrop:bg-black/40`}
		>
			<div className="flex flex-col gap-3 p-4">
				<h2 className="font-medium">{title}</h2>
				{children}
			</div>
		</dialog>
	)
}
