import 'server-only'
import { connection } from 'next/server'
import { cookies } from 'next/headers'
import { PERIOD_COOKIE, resolvePeriod } from './period.js'
import { currentYearMonth, todayIso } from './dates.js'

/**
 * Mês atual (São Paulo) calculado na hora da requisição. Com cacheComponents, ler o relógio sem antes
 * esperar a requisição faz o Next tentar pré-renderizar o valor ("blocking-prerender-current-time").
 */
export async function currentYearMonthAtRequest() {
	await connection()
	return currentYearMonth()
}

/** Hoje (YYYY-MM-DD, São Paulo), calculado na hora da requisição. */
export async function todayAtRequest() {
	await connection()
	return todayIso()
}

/**
 * Mês/ano da tela: ?ano=&mes= da URL, senão o último escolhido (cookie), senão o mês atual.
 * @param {{ ano?: string, mes?: string }} params searchParams já resolvidos
 */
export async function selectedPeriodAtRequest(params) {
	const [now, store] = await Promise.all([currentYearMonthAtRequest(), cookies()])
	return { ...resolvePeriod(params, store.get(PERIOD_COOKIE)?.value, now), now }
}
