import 'server-only'
import { connection } from 'next/server'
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
