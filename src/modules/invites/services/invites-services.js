import { v4 as uuidv4 } from 'uuid'
import AuthUtils from '../../../utils/auth-utils.js'
import { AppError } from '../../../utils/app-error.js'
import { logInfo } from '../../../utils/logger.js'
import { generateInviteCode, hashInviteCode, inviteStatus } from '../invite-code.js'
import {
	createInviteRepo, listInvitesRepo, deleteUnusedInviteRepo, getOwnInviteRepo, registerWithInviteRepo
} from '../repositories/invites-repository.js'

/** Gera um convite. O código só existe nesta resposta: o banco guarda o hash. */
export async function createInvite() {
	const code = generateInviteCode()
	const row = await createInviteRepo(hashInviteCode(code))
	return { id: row.id, code, expiresAt: row.expiresAt, createdAt: row.createdAt }
}

/** Convites do admin logado, com a situação (VALID, USED, EXPIRED) pelo relógio do banco. */
export async function getInvites() {
	const rows = await listInvitesRepo()
	return rows.map(({ now, ...r }) => ({ ...r, status: inviteStatus(r, now) }))
}

/** Revoga (apaga) um convite ainda não usado. */
export async function deleteInvite(id) {
	const deleted = await deleteUnusedInviteRepo(id)
	if (deleted) return deleted
	const own = await getOwnInviteRepo(id)
	if (!own) throw new AppError(404, 'invite not found')
	throw new AppError(409, 'invite was already used')
}

/**
 * Cadastro público com convite. Perfil sempre "user". A mesma mensagem para código inexistente, vencido ou usado.
 * Login repetido dá 409 (só chega aqui quem tem convite válido).
 */
export async function register({ inviteCode, login, name, password }) {
	const { salt, hash } = await AuthUtils.buildHashPwdAndSalt(password)
	const id = uuidv4()
	const ok = await registerWithInviteRepo(hashInviteCode(inviteCode), { id, login, name, role: 'user', password: `${hash}:${salt}` })
	if (!ok) throw new AppError(400, 'Invalid or expired invite.')
	logInfo(`User ${login} registered with invite`)
	return { login, name }
}
