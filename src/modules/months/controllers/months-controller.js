import { logInfo } from '../../../utils/logger.js'
import { getMonths, setMonth } from '../services/months-services.js'

export async function getMonthsController(req, res) {
	try {
		res.success(await getMonths(req.params.year), 'consult proceed successful.')
	} catch (error) {
		res.error(400, error, 'Failure on getting months')
	}
}

export async function setMonthController(req, res) {
	try {
		const result = await setMonth(req.params, req.body)
		logInfo(`month ${result.closed ? 'closed' : 'reopened'} successful`)
		res.success(result, 'month saved successful.')
	} catch (error) {
		res.error(400, error, 'Failure on saving month')
	}
}
