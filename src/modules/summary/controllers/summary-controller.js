import { getMonthSummary } from '../services/summary-services.js'

export async function getMonthSummaryController(req, res) {
	try {
		res.success(await getMonthSummary(req.params), 'consult proceed successful.')
	} catch (error) {
		res.error(400, error, 'Failure on getting summary')
	}
}
