'use server'

import { refresh } from 'next/cache'
import { api } from '@/lib/api'
import { runAction, assertUuid, assertInt } from '@/lib/action-result'

const invalid = () => Object.assign(new Error('Validation failed'), { status: 400 })

function cleanName(name) {
	const value = String(name ?? '').trim()
	if (!value || value.length > 40) throw invalid()
	return value
}

async function done(fn) {
	const result = await runAction(fn)
	if (result.ok) refresh()
	return result
}

export async function createAccount({ name, type, closingDay, dueDay }) {
	return done(() => {
		const body = { name: cleanName(name), type: assertInt(type, 1, 2) }
		if (type === 2) {
			body.closingDay = assertInt(closingDay, 1, 31)
			body.dueDay = assertInt(dueDay, 1, 31)
		}
		return api('/accounts', { method: 'POST', body })
	})
}

export async function updateAccount(id, changes) {
	return done(() => {
		const body = {}
		if ('name' in changes) body.name = cleanName(changes.name)
		if ('closingDay' in changes) body.closingDay = assertInt(changes.closingDay, 1, 31)
		if ('dueDay' in changes) body.dueDay = assertInt(changes.dueDay, 1, 31)
		if ('archived' in changes) body.archived = Boolean(changes.archived)
		if (!Object.keys(body).length) throw invalid()
		return api(`/accounts/${assertUuid(id)}`, { method: 'PUT', body })
	})
}

export async function deleteAccount(id) {
	return done(() => api(`/accounts/${assertUuid(id)}`, { method: 'DELETE' }))
}
