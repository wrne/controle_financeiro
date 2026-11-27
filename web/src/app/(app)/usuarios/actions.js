'use server'

import { refresh } from 'next/cache'
import { api } from '@/lib/api'
import { runAction, assertUuid } from '@/lib/action-result'

async function done(fn) {
	const result = await runAction(fn)
	if (result.ok) refresh()
	return result
}

/** Gera um convite. O código só vem nesta resposta (o banco guarda o hash). */
export async function createInvite() {
	return done(() => api('/invites', { method: 'POST' }))
}

export async function revokeInvite(id) {
	return done(() => api(`/invites/${assertUuid(id)}`, { method: 'DELETE' }))
}
