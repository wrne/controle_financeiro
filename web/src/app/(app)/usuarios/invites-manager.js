'use client'

import { useState, useTransition } from 'react'
import { formatDateTimeBR } from '@/lib/dates'
import { INVITE_STATUS_LABEL, inviteLink } from '@/lib/invites'
import { Notice, buttonClass, primaryButtonClass, iconButtonClass } from '@/components/ui'
import { createInvite, revokeInvite } from './actions'

const STATUS_CLASS = {
	VALID: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
	USED: 'bg-background text-muted',
	EXPIRED: 'bg-background text-muted'
}

export function InvitesManager({ invites }) {
	const [error, setError] = useState(null)
	const [created, setCreated] = useState(null) // { code, link, expiresAt }
	const [copied, setCopied] = useState(null)
	const [pending, startTransition] = useTransition()

	function generate() {
		startTransition(async () => {
			const result = await createInvite()
			if (!result.ok) return setError(result.error)
			setError(null)
			setCopied(null)
			setCreated({ code: result.data.code, link: inviteLink(window.location.origin, result.data.code), expiresAt: result.data.expiresAt })
		})
	}

	function revoke(invite) {
		if (!confirm('Revogar este convite? O link deixa de funcionar.')) return
		startTransition(async () => {
			const result = await revokeInvite(invite.id)
			setError(result.ok ? null : result.error)
		})
	}

	async function copy(text, what) {
		try {
			await navigator.clipboard.writeText(text)
			setCopied(what)
		} catch {
			setError('Não foi possível copiar. Selecione o texto e copie à mão.')
		}
	}

	return (
		<div className={pending ? 'opacity-70 transition-opacity' : ''} aria-busy={pending}>
			{error && <Notice onClose={() => setError(null)}>{error}</Notice>}

			<div className="mb-4">
				<button type="button" className={primaryButtonClass} onClick={generate} disabled={pending}>Gerar convite</button>
			</div>

			{created && (
				<section className="mb-5 rounded-xl border border-accent/50 bg-surface p-4 text-sm">
					<h2 className="mb-1 font-medium">Convite gerado</h2>
					<p className="mb-3 text-xs text-muted">
						Envie agora: o código não aparece de novo. Vale até {formatDateTimeBR(created.expiresAt)}, para um cadastro só.
					</p>
					<div className="flex flex-col gap-2">
						<div className="flex flex-wrap items-center gap-2">
							<span className="w-14 text-xs text-muted">Link</span>
							<code className="min-w-0 flex-1 break-all rounded bg-background px-2 py-1 text-xs">{created.link}</code>
							<button type="button" className={buttonClass} onClick={() => copy(created.link, 'link')}>{copied === 'link' ? 'Copiado' : 'Copiar link'}</button>
						</div>
						<div className="flex flex-wrap items-center gap-2">
							<span className="w-14 text-xs text-muted">Código</span>
							<code className="min-w-0 flex-1 break-all rounded bg-background px-2 py-1 text-xs">{created.code}</code>
							<button type="button" className={buttonClass} onClick={() => copy(created.code, 'code')}>{copied === 'code' ? 'Copiado' : 'Copiar código'}</button>
						</div>
					</div>
					<div className="mt-3 flex justify-end">
						<button type="button" className={iconButtonClass} onClick={() => setCreated(null)}>Fechar</button>
					</div>
				</section>
			)}

			<div className="overflow-x-auto rounded-xl border border-line bg-surface">
				<table className="w-full text-sm">
					<thead>
						<tr className="border-b border-line text-left text-xs text-muted">
							<th className="px-3 py-2 font-medium">Gerado em</th>
							<th className="px-2 py-2 font-medium">Vale até</th>
							<th className="px-2 py-2 font-medium">Situação</th>
							<th className="px-2 py-2 font-medium">Usado por</th>
							<th className="px-3 py-2" />
						</tr>
					</thead>
					<tbody>
						{invites.map((i) => (
							<tr key={i.id} className="border-t border-line/60">
								<td className="whitespace-nowrap px-3 py-1.5 tabular-nums">{formatDateTimeBR(i.createdAt)}</td>
								<td className="whitespace-nowrap px-2 py-1.5 tabular-nums">{formatDateTimeBR(i.expiresAt)}</td>
								<td className="px-2 py-1.5"><span className={`rounded px-1.5 text-xs ${STATUS_CLASS[i.status]}`}>{INVITE_STATUS_LABEL[i.status]}</span></td>
								<td className="px-2 py-1.5">{i.usedByLogin ? <>{i.usedByLogin} <span className="text-xs text-muted">em {formatDateTimeBR(i.usedAt)}</span></> : <span className="text-muted">—</span>}</td>
								<td className="px-3 py-1.5 text-right">
									{i.status !== 'USED' && <button type="button" className={`${iconButtonClass} hover:text-red-600`} onClick={() => revoke(i)} disabled={pending}>{i.status === 'VALID' ? 'Revogar' : 'Apagar'}</button>}
								</td>
							</tr>
						))}
						{invites.length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-center text-muted">Nenhum convite gerado.</td></tr>}
					</tbody>
				</table>
			</div>
		</div>
	)
}
