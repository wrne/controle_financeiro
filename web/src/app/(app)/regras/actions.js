'use server'

import { refresh } from 'next/cache'
import { api } from '@/lib/api'
import { runAction, assertUuid } from '@/lib/action-result'

const MATCH_TYPES = ['EXACT', 'PREFIX']
const MODES = ['AUTO', 'SUGGEST']
const invalid = () => Object.assign(new Error('Validation failed'), { status: 400 })

function cleanRule(data, partial = false) {
	const body = {}
	if (!partial || 'matchType' in data) {
		if (!MATCH_TYPES.includes(data.matchType)) throw invalid()
		body.matchType = data.matchType
	}
	if (!partial || 'pattern' in data) {
		const pattern = String(data.pattern ?? '').trim()
		if (!pattern || pattern.length > 200) throw invalid()
		body.pattern = pattern
	}
	if (!partial || 'categoryId' in data) body.categoryId = assertUuid(data.categoryId)
	if (!partial || 'mode' in data) {
		if (!MODES.includes(data.mode)) throw invalid()
		body.mode = data.mode
	}
	if (!Object.keys(body).length) throw invalid()
	return body
}

async function done(fn) {
	const result = await runAction(fn)
	if (result.ok) refresh()
	return result
}

export async function createRule(data) {
	return done(() => api('/categorization-rules', { method: 'POST', body: cleanRule(data) }))
}

export async function updateRule(id, changes) {
	return done(() => api(`/categorization-rules/${assertUuid(id)}`, { method: 'PUT', body: cleanRule(changes, true) }))
}

export async function deleteRule(id) {
	return done(() => api(`/categorization-rules/${assertUuid(id)}`, { method: 'DELETE' }))
}
