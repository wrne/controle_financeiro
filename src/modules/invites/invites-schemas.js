import { z } from 'zod'
import { newUserSchema } from '../users/users-schemas.js'
import { isInviteCodeFormat } from './invite-code.js'

// Cadastro com convite: o perfil é sempre "user" (o campo role não é aceito aqui).
export const registerSchema = newUserSchema.omit({ role: true }).extend({
	inviteCode: z.string().trim().refine(isInviteCodeFormat, 'invalid invite code')
})
