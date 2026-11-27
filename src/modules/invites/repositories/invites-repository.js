import { db } from '../../../infra/db/database-connection.js'
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm'
import { invites, users } from '../../../infra/db/schemas.js'
import { getStorage } from '../../../utils/context-utils.js'
import { INVITE_TTL_HOURS } from '../invite-code.js'

// Convites não são tabela de domínio (não têm user_id): o filtro é pelo admin que gerou.
async function currentUserId() {
	return (await getStorage()).userId
}

const inviteColumns = {
	id: invites.id,
	expiresAt: invites.expiresAt,
	usedAt: invites.usedAt,
	usedByLogin: users.login,
	createdAt: invites.createdAt
}

/** Cria o convite com validade calculada no banco (mesmo relógio do uso). */
export async function createInviteRepo(codeHash) {
	const [row] = await db.insert(invites).values({
		createdBy: await currentUserId(),
		codeHash,
		expiresAt: sql`now() + make_interval(hours => ${INVITE_TTL_HOURS})`
	}).returning({ id: invites.id, expiresAt: invites.expiresAt, createdAt: invites.createdAt })
	return row
}

/** Convites do admin logado, do mais novo ao mais antigo, com o login de quem usou. `now` é o relógio do banco. */
export async function listInvitesRepo() {
	const rows = await db.select({ ...inviteColumns, now: sql`now()`.mapWith((v) => new Date(v)) }).from(invites)
		.leftJoin(users, eq(users.id, invites.usedBy))
		.where(eq(invites.createdBy, await currentUserId()))
		.orderBy(desc(invites.createdAt))
		.limit(100)
	return rows
}

/** Apaga um convite ainda não usado do admin logado. */
export async function deleteUnusedInviteRepo(id) {
	const rows = await db.delete(invites)
		.where(and(eq(invites.id, id), eq(invites.createdBy, await currentUserId()), isNull(invites.usedAt)))
		.returning({ id: invites.id })
	return rows[0]
}

export async function getOwnInviteRepo(id) {
	const rows = await db.select({ id: invites.id, usedAt: invites.usedAt }).from(invites)
		.where(and(eq(invites.id, id), eq(invites.createdBy, await currentUserId())))
	return rows[0]
}

class InviteNotValid extends Error {}

/**
 * Cadastro com convite, numa transação só: trava o convite (válido e não usado), cria o usuário e marca o convite.
 * O convite é conferido antes do login, para um login repetido não ser revelado a quem não tem convite.
 * Duas pessoas com o mesmo código ao mesmo tempo: a segunda espera a trava e não acha mais o convite livre.
 * Login repetido desfaz tudo (o convite continua valendo).
 * @returns {Promise<boolean>} false se o convite não vale
 */
export async function registerWithInviteRepo(codeHash, user) {
	return db.transaction(async (tx) => {
		const [invite] = await tx.select({ id: invites.id }).from(invites)
			.where(and(eq(invites.codeHash, codeHash), isNull(invites.usedAt), gt(invites.expiresAt, sql`now()`)))
			.for('update')
		if (!invite) return false
		await tx.insert(users).values(user)
		await tx.update(invites).set({ usedAt: sql`now()`, usedBy: user.id, updatedAt: new Date() }).where(eq(invites.id, invite.id))
		return true
	})
}
