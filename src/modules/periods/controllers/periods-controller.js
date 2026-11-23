import { getAllPeriods, getPeriod } from "../services/periods-services.js"

export async function getAllPeriodsController(req, res) {
	try {
		res.success(await getAllPeriods(req.query), 'consult proceed successful.')
	} catch (error) {
		res.error(400, error, 'Failure on getting periods')
	}
}

export async function getPeriodController(req, res) {
	try {
		res.success(await getPeriod(req.params.id), 'consult proceed successful.')
	} catch (error) {
		res.error(400, error, 'Failure on getting periods')
	}
}
