import { logInfo } from '../../../utils/logger.js'
import { getRules, createRule, updateRule, deleteRule, autoCategorize } from '../services/categorization-services.js'

export async function getRulesController(req, res) {
	try {
		res.success(await getRules(), 'consult proceed successful.')
	} catch (error) {
		res.error(400, error, 'Failure on getting rules')
	}
}

export async function createRuleController(req, res) {
	try {
		const rule = await createRule(req.body)
		logInfo('categorization rule created successful')
		res.success(rule, 'rule created successful.')
	} catch (error) {
		res.error(400, error, 'Failure on creating rule')
	}
}

export async function updateRuleController(req, res) {
	try {
		const rule = await updateRule(req.params.id, req.body)
		logInfo('categorization rule updated successful')
		res.success(rule, 'rule updated successful.')
	} catch (error) {
		res.error(400, error, 'Failure on updating rule')
	}
}

export async function deleteRuleController(req, res) {
	try {
		const rule = await deleteRule(req.params.id)
		logInfo('categorization rule deleted successful')
		res.success(rule, 'rule deleted successful.')
	} catch (error) {
		res.error(400, error, 'Failure on deleting rule')
	}
}

export async function autoCategorizeController(req, res) {
	try {
		const result = await autoCategorize(req.body)
		logInfo(`auto categorization: ${result.applied} applied, ${result.suggested} suggested`)
		res.success(result, 'auto categorization done.')
	} catch (error) {
		res.error(400, error, 'Failure on auto categorization')
	}
}
