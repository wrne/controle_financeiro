'use server'

import { refresh } from 'next/cache'
import { api } from '@/lib/api'
import { runAction, assertInt } from '@/lib/action-result'

/** Fecha (o Resultado passa a usar o realizado) ou reabre o mês. */
export async function setMonthClosed(year, month, closed) {
	const result = await runAction(() => {
		assertInt(year, 2000, 2100)
		assertInt(month, 1, 12)
		return api(`/months/${year}/${month}`, { method: 'PUT', body: { closed: Boolean(closed) } })
	})
	if (result.ok) refresh()
	return result
}
