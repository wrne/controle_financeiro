import { logInfo } from '../../../utils/logger.js'
import { createInvite, getInvites, deleteInvite, register } from '../services/invites-services.js'

export async function createInviteController(req, res) {
	try {
		const invite = await createInvite()
		// Nunca registrar o código no log.
		logInfo(`invite ${invite.id} created by ${req.user}`)
		res.success(invite, 'invite created successful.')
	} catch (error) {
		res.error(400, error, 'Failure on creating invite')
	}
}

export async function getInvitesController(req, res) {
	try {
		res.success(await getInvites(), 'consult proceed successful.')
	} catch (error) {
		res.error(400, error, 'Failure on getting invites')
	}
}

export async function deleteInviteController(req, res) {
	try {
		const invite = await deleteInvite(req.params.id)
		logInfo(`invite ${invite.id} revoked by ${req.user}`)
		res.success(invite, 'invite revoked successful.')
	} catch (error) {
		res.error(400, error, 'Failure on revoking invite')
	}
}

export async function registerController(req, res) {
	try {
		res.success(await register(req.body), 'user registered successful.')
	} catch (error) {
		res.error(400, error, 'Registration failed')
	}
}
