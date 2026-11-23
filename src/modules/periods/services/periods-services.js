import { AppError } from '../../../utils/app-error.js'
import { getAllPeriodsRepo, getPeriodByIdRepo } from '../repositories/periods-repository.js'

// Faturas são criadas sozinhas (pela importação da fatura, na Entrega 2b), a partir dos dias da conta.

export async function getAllPeriods(filters) {
	return getAllPeriodsRepo(filters)
}

export async function getPeriod(id) {
	const row = await getPeriodByIdRepo(id)
	if (!row) throw new AppError(404, 'period not found')
	return row
}
