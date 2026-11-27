// Código do convite de cadastro (funções puras). O código aparece uma vez para o admin; o banco guarda só o hash.

import { createHash, randomBytes } from 'node:crypto'

/** Validade do convite: 24 horas. */
export const INVITE_TTL_HOURS = 24

/** Código aleatório (24 bytes, base64url: 32 caracteres, seguro para URL). */
export function generateInviteCode() {
	return randomBytes(24).toString('base64url')
}

/** Formato aceito na entrada (evita consultar o banco com lixo). */
export function isInviteCodeFormat(code) {
	return typeof code === 'string' && /^[A-Za-z0-9_-]{32}$/.test(code)
}

/** Hash guardado no banco (SHA-256 em hex). O código tem 192 bits aleatórios: não precisa de salt. */
export function hashInviteCode(code) {
	return createHash('sha256').update(code, 'utf8').digest('hex')
}

/**
 * Situação do convite.
 * @param {{ usedAt: Date|null, expiresAt: Date }} invite
 * @param {Date} now
 * @returns {'USED'|'EXPIRED'|'VALID'}
 */
export function inviteStatus(invite, now) {
	if (invite.usedAt) return 'USED'
	if (invite.expiresAt.getTime() <= now.getTime()) return 'EXPIRED'
	return 'VALID'
}
