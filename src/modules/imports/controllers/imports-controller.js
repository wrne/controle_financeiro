import { logInfo } from '../../../utils/logger.js'
import { previewImport, importInvoice, getImports, getImport, undoImport } from '../services/imports-services.js'

export async function previewImportController(req, res) {
	try {
		res.success(await previewImport(req.file, req.body), 'invoice read successful.')
	} catch (error) {
		res.error(400, error, 'Failure on reading invoice')
	}
}

export async function importInvoiceController(req, res) {
	try {
		const result = await importInvoice(req.file, req.body)
		logInfo(`invoice imported: ${result.insertedCount} inserted, ${result.duplicateCount} duplicated, ${result.removedCount} removed`)
		res.success(result, 'invoice imported successful.')
	} catch (error) {
		res.error(400, error, 'Failure on importing invoice')
	}
}

export async function getImportsController(req, res) {
	try {
		res.success(await getImports(req.query), 'consult proceed successful.')
	} catch (error) {
		res.error(400, error, 'Failure on getting imports')
	}
}

export async function getImportController(req, res) {
	try {
		res.success(await getImport(req.params.id), 'consult proceed successful.')
	} catch (error) {
		res.error(400, error, 'Failure on getting import')
	}
}

export async function undoImportController(req, res) {
	try {
		const result = await undoImport(req.params.id)
		logInfo(`import undone: ${result.deletedCount} transaction(s) deleted`)
		res.success(result, 'import undone successful.')
	} catch (error) {
		res.error(400, error, 'Failure on undoing import')
	}
}
