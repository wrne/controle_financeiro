'use server'

import { refresh } from 'next/cache'
import { api } from '@/lib/api'
import { runAction, assertUuid, assertInt } from '@/lib/action-result'

const MAX_CENTS = 9_999_999_999_999
const invalid = () => Object.assign(new Error('Validation failed'), { status: 400 })

function cleanDate(value) {
	if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw invalid()
	return value
}

function cleanDescription(value) {
	const text = String(value ?? '').trim()
	if (!text || text.length > 200) throw invalid()
	return text
}

function cleanNote(value) {
	const text = typeof value === 'string' ? value.trim() : ''
	if (text.length > 500) throw invalid()
	return text || null
}

function cleanAmount(value) {
	assertInt(value, -MAX_CENTS, MAX_CENTS)
	if (value === 0) throw invalid()
	return value
}

const optionalUuid = (value) => (value ? assertUuid(value) : null)
const cleanYear = (v) => assertInt(v, 2000, 2100)
const cleanMonth = (v) => assertInt(v, 1, 12)

/** Recorrência: dia do mês e último mês opcional. null = parar de repetir. */
function cleanRecurrence(value) {
	if (value === null) return null
	const body = { dayOfMonth: assertInt(value?.dayOfMonth, 1, 31), endYear: null, endMonth: null }
	if (value.endYear != null && value.endMonth != null) {
		body.endYear = cleanYear(value.endYear)
		body.endMonth = cleanMonth(value.endMonth)
	}
	return body
}

async function done(fn) {
	const result = await runAction(fn)
	if (result.ok) refresh()
	return result
}

/** Lançamento manual (conta corrente). Com reimbursesId, é reembolso daquela despesa. */
export async function createTransaction(data) {
	return done(() => {
		const body = {
			date: cleanDate(data.date),
			description: cleanDescription(data.description),
			amountCents: cleanAmount(data.amountCents),
			accountId: assertUuid(data.accountId),
			note: cleanNote(data.note)
		}
		if (data.reimbursesId) body.reimbursesId = assertUuid(data.reimbursesId)
		else body.categoryId = optionalUuid(data.categoryId)
		if (data.recurrence) body.recurrence = cleanRecurrence(data.recurrence)
		return api('/transactions', { method: 'POST', body })
	})
}

export async function updateTransaction(id, changes) {
	return done(() => {
		const body = {}
		if ('date' in changes) body.date = cleanDate(changes.date)
		if ('description' in changes) body.description = cleanDescription(changes.description)
		if ('amountCents' in changes) body.amountCents = cleanAmount(changes.amountCents)
		if ('categoryId' in changes) body.categoryId = optionalUuid(changes.categoryId)
		if ('note' in changes) body.note = cleanNote(changes.note)
		if ('ignored' in changes) body.ignored = Boolean(changes.ignored)
		if ('recurrence' in changes) body.recurrence = cleanRecurrence(changes.recurrence)
		if (!Object.keys(body).length) throw invalid()
		return api(`/transactions/${assertUuid(id)}`, { method: 'PUT', body })
	})
}

export async function deleteTransaction(id) {
	return done(() => api(`/transactions/${assertUuid(id)}`, { method: 'DELETE' }))
}

/** Mesma categoria (ou pendente, com null) em vários lançamentos. */
export async function categorizeTransactions(ids, categoryId) {
	return done(() => {
		if (!Array.isArray(ids) || ids.length < 1 || ids.length > 500) throw invalid()
		return api('/transactions/categorize', { method: 'PUT', body: { ids: ids.map(assertUuid), categoryId: optionalUuid(categoryId) } })
	})
}

/** Classifica sozinho os pendentes do mês de caixa (histórico e regras AUTO). Sugestões continuam pendentes. */
export async function autoCategorize(year, month) {
	return done(() => api('/transactions/auto-categorize', { method: 'POST', body: { year: assertInt(year, 2000, 2100), month: assertInt(month, 1, 12) } }))
}

// --- Recorrentes (cadastrados no próprio lançamento) ---

/** Reajuste: o valor vale do mês informado em diante (os seguintes seguem; os anteriores não mudam). */
export async function setRecurringAmount(id, fromYear, fromMonth, amountCents) {
	return done(() => api(`/recurring/${assertUuid(id)}/amount`, {
		method: 'PUT',
		body: { fromYear: cleanYear(fromYear), fromMonth: cleanMonth(fromMonth), amountCents: cleanAmount(amountCents) }
	}))
}

/** Lança a ocorrência do mês. Valor diferente vale também para os seguintes, a não ser com onlyThisMonth. */
export async function launchRecurring(id, { year, month, date, amountCents, onlyThisMonth }) {
	return done(() => {
		const body = { year: cleanYear(year), month: cleanMonth(month) }
		if (date !== undefined) body.date = cleanDate(date)
		if (amountCents !== undefined) body.amountCents = cleanAmount(amountCents)
		if (onlyThisMonth) body.onlyThisMonth = true
		return api(`/recurring/${assertUuid(id)}/launch`, { method: 'POST', body })
	})
}

export async function launchAllRecurring(year, month) {
	return done(() => api('/recurring/launch-all', { method: 'POST', body: { year: cleanYear(year), month: cleanMonth(month) } }))
}

export async function skipRecurring(id, year, month, skipped) {
	return done(() => api(`/recurring/${assertUuid(id)}/skip`, {
		method: 'PUT',
		body: { year: cleanYear(year), month: cleanMonth(month), skipped: Boolean(skipped) }
	}))
}

/** Para de repetir a partir do mês (este e os seguintes deixam de aparecer). */
export async function stopRecurring(id, year, month) {
	return done(() => api(`/recurring/${assertUuid(id)}/stop`, { method: 'POST', body: { year: cleanYear(year), month: cleanMonth(month) } }))
}
