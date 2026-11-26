'use server'

import { refresh } from 'next/cache'
import { api } from '@/lib/api'
import { runAction, assertUuid } from '@/lib/action-result'

/** Desfaz uma importação de fatura (apaga os lançamentos que ela criou). */
export async function undoImport(id) {
	const result = await runAction(() => api(`/imports/${assertUuid(id)}`, { method: 'DELETE' }), 'Não foi possível desfazer. Tente de novo.')
	if (result.ok) refresh()
	return result
}
