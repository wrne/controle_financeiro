'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { apiClient } from '@/lib/api-client'
import { friendlyError } from '@/lib/api-errors'
import { formatBRL } from '@/lib/money'
import { formatDateBR, MONTH_LONG } from '@/lib/dates'
import { Modal } from '@/components/modal'
import { Notice, inputClass, buttonClass, primaryButtonClass, signedClass } from '@/components/ui'

const MAX_BYTES = 2 * 1024 * 1024
const KIND_LABEL = { PURCHASE: 'compra', CREDIT: 'crédito', FEE: 'tarifa' }

function formData(file, accountId, extra = {}) {
	const form = new FormData()
	form.set('accountId', accountId)
	for (const [k, v] of Object.entries(extra)) form.set(k, v)
	form.set('file', file)
	return form
}

/**
 * Importação da fatura em dois passos: conferência (POST /imports/preview, não grava) e importação.
 * O arquivo vai pelo proxy /api do Next (com o token do cookie httpOnly), não por Server Action.
 */
export function ImportDialog({ cards, onClose }) {
	const router = useRouter()
	const [accountId, setAccountId] = useState(cards[0]?.id ?? '')
	const [file, setFile] = useState(null)
	const [preview, setPreview] = useState(null)
	const [result, setResult] = useState(null)
	const [removeMissing, setRemoveMissing] = useState(false)
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState(null)

	async function call(fn, fallback) {
		setBusy(true)
		setError(null)
		try {
			return await fn()
		} catch (e) {
			setError(friendlyError(e, fallback))
			return null
		} finally {
			setBusy(false)
		}
	}

	async function check(e) {
		e.preventDefault()
		if (!file) return
		if (file.size > MAX_BYTES) return setError('Arquivo grande demais (máximo de 2 MB).')
		const data = await call(() => apiClient('/imports/preview', { method: 'POST', body: formData(file, accountId) }), 'Não foi possível ler o arquivo.')
		if (data) {
			setPreview(data)
			setRemoveMissing(false)
		}
	}

	async function confirmImport() {
		const data = await call(
			() => apiClient('/imports', { method: 'POST', body: formData(file, accountId, { removeMissing: String(removeMissing) }) }),
			'Não foi possível importar. Tente de novo.'
		)
		if (data) {
			setResult(data)
			router.refresh()
		}
	}

	const card = cards.find((c) => c.id === accountId)
	const p = preview
	const removableMissing = p?.missing.filter((m) => !m.hasReimbursements) ?? []
	const blockedMissing = p ? p.missing.length - removableMissing.length : 0
	const nothingToDo = p && p.newCount === 0 && !(removeMissing && p.missing.length > 0)

	return (
		<Modal title="Importar fatura do cartão" onClose={onClose} wide>
			{error && <Notice onClose={() => setError(null)}>{error}</Notice>}

			{result ? (
				<ImportResult result={result} onClose={onClose} />
			) : !p ? (
				<form onSubmit={check} className="flex flex-col gap-3 text-sm">
					<label className="flex flex-col gap-1">
						<span className="text-muted">Cartão</span>
						<select value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass} required>
							{cards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
						</select>
					</label>
					<label className="flex flex-col gap-1">
						<span className="text-muted">Arquivo .xlsx exportado do Itaú (fatura aberta ou fechada)</span>
						<input
							type="file"
							accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
							onChange={(e) => setFile(e.target.files?.[0] ?? null)}
							className="text-sm"
							required
						/>
					</label>
					<p className="text-xs text-muted">Nada é gravado neste passo: primeiro vem a conferência.</p>
					<div className="flex justify-end gap-2">
						<button type="button" className={buttonClass} onClick={onClose}>Cancelar</button>
						<button type="submit" className={primaryButtonClass} disabled={!file || !accountId || busy}>{busy ? 'Lendo…' : 'Conferir'}</button>
					</div>
				</form>
			) : (
				<div className="flex flex-col gap-3 text-sm">
					<dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
						<dt className="text-muted">Cartão</dt>
						<dd>
							{card?.name}
							{p.cardFinal && <span className="text-muted"> · arquivo do cartão final {p.cardFinal}</span>}
						</dd>
						<dt className="text-muted">Mês de caixa</dt>
						<dd>
							<span className="font-medium capitalize">{MONTH_LONG[p.cashMonth - 1]}/{p.cashYear}</span>
							<span className="text-muted"> · vence em {formatDateBR(p.dueDate)}{p.partial ? ' · fatura aberta (parcial)' : ''}</span>
						</dd>
						<dt className="text-muted">Total do arquivo</dt>
						<dd className="tabular-nums">{p.headerTotalCents === null ? '—' : formatBRL(p.headerTotalCents)}</dd>
						<dt className="text-muted">Soma das linhas</dt>
						<dd className="tabular-nums">
							{formatBRL(p.linesTotalCents)}
							{p.totalStatus === 'MATCH' && <span className="ml-2 text-emerald-700 dark:text-emerald-400">✓ confere</span>}
							{p.totalStatus === 'CARRY' && (
								<div className="text-emerald-700 dark:text-emerald-400">
									✓ confere com o saldo da fatura anterior: {formatBRL(p.carryOverCents)} que ficaram sem pagar
									(total anterior {formatBRL(p.previousTotalCents)}, pago {formatBRL(-p.paymentCents)}). Esse saldo já pesou no mês anterior e não é lançado de novo.
								</div>
							)}
							{p.totalStatus === 'MISMATCH' && (
								<div className="text-amber-700 dark:text-amber-400">
									⚠ não confere: o arquivo tem {formatBRL(p.differenceCents)} a mais que as linhas.
									{p.paymentCents < 0 && ' Costuma ser saldo da fatura anterior que não foi paga inteira'}
									{p.paymentCents < 0 && (p.previousTotalCents === null
										? ` (importe a fatura anterior, fechada, para conferir; o pagamento foi de ${formatBRL(-p.paymentCents)}).`
										: ` (total anterior ${formatBRL(p.previousTotalCents)}, pago ${formatBRL(-p.paymentCents)}).`)}
								</div>
							)}
						</dd>
						<dt className="text-muted">Linhas</dt>
						<dd>
							{p.lines.count} ({p.lines.purchases} compra(s), {p.lines.credits} crédito(s), {p.lines.fees} tarifa(s), {p.lines.installments} parcela(s))
							{p.lines.cards.length > 0 && <span className="text-muted"> · finais {p.lines.cards.join(', ')}</span>}
							{p.paymentCount > 0 && <div className="text-xs text-muted">Pagamento da fatura anterior: ignorado ({p.paymentCount} linha).</div>}
						</dd>
						<dt className="text-muted">A importar</dt>
						<dd>
							<span className="font-medium">{p.newCount} nova(s)</span>
							{p.duplicateCount > 0 && <span className="text-muted">, {p.duplicateCount} já importada(s) (serão puladas)</span>}
						</dd>
						{p.newCount > 0 && p.categorization && (
							<>
								<dt className="text-muted">Classificação</dt>
								<dd>
									{p.categorization.auto} sozinha(s) pelo histórico ou regra, {p.categorization.suggested} com sugestão, {p.categorization.none} sem histórico
									<div className="text-xs text-muted">As classificadas sozinhas ficam em Lançamentos → Automáticos para revisar.</div>
								</dd>
							</>
						)}
					</dl>

					{!p.dueDateMatches && (
						<Notice kind="warning">
							Pelos dias cadastrados no cartão, o vencimento seria {formatDateBR(p.expectedDueDate)}. O mês de caixa segue o vencimento do arquivo;
							se o dia mudou, ajuste o cartão em Contas.
						</Notice>
					)}
					{p.monthClosed && (
						<Notice>O mês de caixa desta fatura está fechado. Reabra o mês no Resultado antes de importar.</Notice>
					)}

					{p.missing.length > 0 && (
						<div className="rounded-md border border-amber-300 bg-amber-50/60 p-2 dark:border-amber-800 dark:bg-amber-950/40">
							<p className="mb-1">{p.missing.length} lançamento(s) importado(s) antes nesta fatura não estão mais no arquivo (compra cancelada ou alterada):</p>
							<ul className="mb-2 max-h-32 overflow-y-auto text-xs">
								{p.missing.map((m) => (
									<li key={m.id} className="flex justify-between gap-3">
										<span>{formatDateBR(m.date)} · {m.description}{m.hasReimbursements ? ' (tem reembolso)' : ''}</span>
										<span className={`tabular-nums ${signedClass(m.amountCents)}`}>{formatBRL(m.amountCents)}</span>
									</li>
								))}
							</ul>
							<label className="flex items-center gap-2">
								<input type="checkbox" checked={removeMissing} onChange={(e) => setRemoveMissing(e.target.checked)} disabled={blockedMissing > 0} />
								Remover esses lançamentos
							</label>
							{blockedMissing > 0 && <p className="mt-1 text-xs text-muted">Há reembolso ligado a um deles: exclua o reembolso antes de remover.</p>}
						</div>
					)}

					{p.newLines.length > 0 && (
						<details>
							<summary className="cursor-pointer text-muted">Ver as {p.newLines.length} linha(s) nova(s)</summary>
							<table className="mt-2 w-full text-xs">
								<tbody>
									{p.newLines.map((l, i) => (
										<tr key={i} className="border-t border-line/60">
											<td className="whitespace-nowrap py-1 pr-2 tabular-nums">{formatDateBR(l.date)}</td>
											<td className="py-1 pr-2">
												{l.description}
												{l.installmentTotal && <span className="ml-1 text-muted">{l.installmentNumber}/{l.installmentTotal}</span>}
												{l.kind !== 'PURCHASE' && <span className="ml-1 text-muted">({KIND_LABEL[l.kind]})</span>}
											</td>
											<td className="py-1 pr-2 text-muted">{l.cardLast4 ? `final ${l.cardLast4}` : ''}</td>
											<td className={`whitespace-nowrap py-1 text-right tabular-nums ${signedClass(l.amountCents)}`}>{formatBRL(l.amountCents)}</td>
										</tr>
									))}
								</tbody>
							</table>
						</details>
					)}

					<div className="flex justify-end gap-2">
						<button type="button" className={buttonClass} onClick={() => setPreview(null)} disabled={busy}>Voltar</button>
						<button type="button" className={primaryButtonClass} onClick={confirmImport} disabled={busy || p.monthClosed || nothingToDo}>
							{busy ? 'Importando…' : nothingToDo ? 'Nada a importar' : 'Importar'}
						</button>
					</div>
				</div>
			)}
		</Modal>
	)
}

function ImportResult({ result: r, onClose }) {
	const month = `ano=${r.cashYear}&mes=${r.cashMonth}`
	return (
		<div className="flex flex-col gap-3 text-sm">
			{r.batch ? (
				<Notice kind="success">
					Fatura de <span className="capitalize">{MONTH_LONG[r.cashMonth - 1]}/{r.cashYear}</span> importada: {r.insertedCount} lançamento(s) novo(s)
					{r.duplicateCount > 0 ? `, ${r.duplicateCount} já existia(m)` : ''}{r.removedCount > 0 ? `, ${r.removedCount} removido(s)` : ''}.
				</Notice>
			) : (
				<Notice kind="success">Nada novo: todas as linhas já estavam importadas.</Notice>
			)}
			<p className="text-muted">
				{r.categorization?.applied
					? `${r.categorization.applied} já entraram classificados pelo histórico ou por regra (revise em Automáticos). Os outros ficam pendentes, ${r.categorization.suggested} com sugestão, e não entram no realizado até serem classificados.`
					: 'Os lançamentos novos entram sem categoria (pendentes) e ficam fora do realizado até serem classificados.'}
			</p>
			<div className="flex justify-end gap-2">
				<button type="button" className={buttonClass} onClick={onClose}>Fechar</button>
				{r.categorization?.applied > 0 && <Link href={`/lancamentos?${month}&filtro=automaticos&visao=agrupado`} className={buttonClass}>Revisar automáticos</Link>}
				{r.insertedCount > (r.categorization?.applied ?? 0) && <Link href={`/lancamentos?${month}&filtro=pendentes&visao=agrupado`} className={primaryButtonClass}>Classificar</Link>}
			</div>
		</div>
	)
}
