import { AppError } from '../../../utils/app-error.js'
import { ACCOUNT_TYPE, daysMatchType } from '../accounts-schemas.js'
import {
	getAllAccountsRepo, getAccountByIdRepo, createAccountRepo, updateAccountRepo, isAccountInUseRepo, deleteAccountRepo
} from '../repositories/accounts-repository.js'

export async function getAllAccounts(filters) {
	return getAllAccountsRepo(filters)
}

export async function getAccount(id) {
	const row = await getAccountByIdRepo(id)
	if (!row) throw new AppError(404, 'account not found')
	return row
}

export async function createAccount({ name, type, closingDay = null, dueDay = null }) {
	return createAccountRepo({ name, type, closingDay, dueDay })
}

export async function updateAccount(id, { archived, ...data }) {
	const current = await getAccount(id)

	// Os dias valem para faturas criadas daqui em diante; as já criadas mantêm as datas.
	if (data.closingDay !== undefined || data.dueDay !== undefined) {
		if (current.type !== ACCOUNT_TYPE.CARD) throw new AppError(400, 'only card accounts have closingDay and dueDay')
		if (!daysMatchType({ ...current, ...data })) throw new AppError(400, 'closingDay and dueDay must be different')
	}
	if (archived !== undefined) data.archivedAt = archived ? new Date() : null

	return updateAccountRepo(id, data)
}

export async function deleteAccount(id) {
	await getAccount(id)
	if (await isAccountInUseRepo(id)) throw new AppError(409, 'account has transactions; archive it instead')
	return deleteAccountRepo(id)
}
