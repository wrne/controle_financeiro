import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inviteLink, extractInviteCode, registerFormError } from './invites.js'
import { formatDateTimeBR } from './dates.js'

const CODE = 'Ab3_-defghijklmnopqrstuvwxyz0123'

test('convite: link e leitura do código (colado puro ou o link inteiro)', () => {
	assert.equal(inviteLink('http://localhost:3002', CODE), `http://localhost:3002/cadastro?convite=${CODE}`)
	assert.equal(extractInviteCode(` ${CODE} `), CODE)
	assert.equal(extractInviteCode(inviteLink('https://financas.exemplo', CODE)), CODE)
	assert.equal(extractInviteCode('curto'), '')
	assert.equal(extractInviteCode(null), '')
})

test('cadastro: validação do formulário', () => {
	const ok = { inviteCode: CODE, name: 'Ana', login: 'ana.silva', password: '12345678', confirm: '12345678' }
	assert.equal(registerFormError(ok), null)
	assert.match(registerFormError({ ...ok, inviteCode: '' }), /convite/)
	assert.match(registerFormError({ ...ok, name: ' ' }), /nome/)
	assert.match(registerFormError({ ...ok, login: 'a b' }), /Login/)
	assert.match(registerFormError({ ...ok, login: 'ab' }), /Login/)
	assert.match(registerFormError({ ...ok, password: '123', confirm: '123' }), /8 caracteres/)
	assert.match(registerFormError({ ...ok, confirm: '12345679' }), /confirmação/)
})

test('data e hora em São Paulo', () => {
	assert.equal(formatDateTimeBR('2026-11-27T17:05:00.000Z'), '27/11/2026 14:05')
	assert.equal(formatDateTimeBR('2026-11-28T02:30:00Z'), '27/11/2026 23:30')
	assert.equal(formatDateTimeBR('lixo'), '')
})
