import { logInfo } from '../../../utils/logger.js'
import {
	getAllRecurring, getRecurring, createRecurring, updateRecurring, deleteRecurring, setRecurringAmount,
	getOccurrences, launchRecurring, launchAllRecurring, setRecurringSkip, stopRecurring
} from '../services/recurring-services.js'

/** Controller padrão: chama o serviço, registra no log e responde. */
function handler(run, { done, failure, log }) {
	return async (req, res) => {
		try {
			const result = await run(req)
			if (log) logInfo(typeof log === 'function' ? log(result) : log)
			res.success(result, done)
		} catch (error) {
			res.error(400, error, failure)
		}
	}
}

export const getAllRecurringController = handler(() => getAllRecurring(), { done: 'consult proceed successful.', failure: 'Failure on getting recurring transactions' })
export const getRecurringController = handler((req) => getRecurring(req.params.id), { done: 'consult proceed successful.', failure: 'Failure on getting recurring transaction' })
export const createRecurringController = handler((req) => createRecurring(req.body), { done: 'recurring transaction created successful.', failure: 'Failure on creating recurring transaction', log: 'recurring transaction created successful' })
export const updateRecurringController = handler((req) => updateRecurring(req.params.id, req.body), { done: 'recurring transaction updated successful.', failure: 'Failure on updating recurring transaction', log: 'recurring transaction updated successful' })
export const deleteRecurringController = handler((req) => deleteRecurring(req.params.id), { done: 'recurring transaction deleted successful.', failure: 'Failure on deleting recurring transaction', log: 'recurring transaction deleted successful' })
export const setRecurringAmountController = handler((req) => setRecurringAmount(req.params.id, req.body), { done: 'recurring amount updated successful.', failure: 'Failure on updating recurring amount', log: 'recurring amount updated successful' })
export const getOccurrencesController = handler((req) => getOccurrences(req.query), { done: 'consult proceed successful.', failure: 'Failure on getting recurring occurrences' })
export const launchRecurringController = handler((req) => launchRecurring(req.params.id, req.body), { done: 'recurring transaction launched successful.', failure: 'Failure on launching recurring transaction', log: 'recurring transaction launched successful' })
export const launchAllRecurringController = handler((req) => launchAllRecurring(req.body), { done: 'recurring transactions launched.', failure: 'Failure on launching recurring transactions', log: (r) => `recurring launch-all: ${r.launched} launched, ${r.failed.length} failed` })
export const setRecurringSkipController = handler((req) => setRecurringSkip(req.params.id, req.body), { done: 'recurring skip updated successful.', failure: 'Failure on skipping recurring transaction', log: 'recurring skip updated successful' })
export const stopRecurringController = handler((req) => stopRecurring(req.params.id, req.body), { done: 'recurring transaction stopped.', failure: 'Failure on stopping recurring transaction', log: 'recurring transaction stopped' })
