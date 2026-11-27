import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateInviteCode, isInviteCodeFormat, hashInviteCode, inviteStatus } from './invite-code.js'

test('código: aleatório, 32 caracteres seguros para URL, formato conferido', () => {
	const a = generateInviteCode(), b = generateInviteCode()
	assert.notEqual(a, b)
	assert.equal(a.length, 32)
	assert.ok(isInviteCodeFormat(a))
	assert.equal(encodeURIComponent(a), a)
	assert.equal(isInviteCodeFormat('curto'), false)
	assert.equal(isInviteCodeFormat(`${a.slice(0, 31)}!`), false)
	assert.equal(isInviteCodeFormat(null), false)
})

test('hash: SHA-256 estável, diferente do código', () => {
	const code = 'A'.repeat(32)
	assert.equal(hashInviteCode(code), hashInviteCode(code))
	assert.equal(hashInviteCode(code).length, 64)
	assert.notEqual(hashInviteCode(code), hashInviteCode('B'.repeat(32)))
	assert.ok(!hashInviteCode(code).includes(code))
})

test('situação: usado vence o resto; vencido no instante exato da validade', () => {
	const now = new Date('2026-11-27T12:00:00Z')
	assert.equal(inviteStatus({ usedAt: null, expiresAt: new Date('2026-11-28T12:00:00Z') }, now), 'VALID')
	assert.equal(inviteStatus({ usedAt: null, expiresAt: now }, now), 'EXPIRED')
	assert.equal(inviteStatus({ usedAt: new Date('2026-11-27T10:00:00Z'), expiresAt: new Date('2026-11-26T00:00:00Z') }, now), 'USED')
})
