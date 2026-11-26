import express from "express";
import {
	previewImportController,
	importInvoiceController,
	getImportsController,
	getImportController,
	undoImportController
} from "../controllers/imports-controller.js"
import { validate, idParams } from "../../../utils/validate.js"
import { singleFile } from "../../../utils/upload.js"
import { previewImportSchema, importSchema, importFilters } from "../imports-schemas.js"

const router = express.Router();

// Fatura do cartão (xlsx do Itaú) em multipart/form-data: campo "file" + accountId (até 2 MB).
router.post('/imports/preview', singleFile('file'), validate({ body: previewImportSchema }), previewImportController); // Conferência, sem gravar
router.post('/imports', singleFile('file'), validate({ body: importSchema }), importInvoiceController); // Importa (idempotente)
router.get('/imports', validate({ query: importFilters }), getImportsController); // Importações (?accountId= &periodId= &year=)
router.get('/imports/:id', validate({ params: idParams }), getImportController); // Consulta específica
router.delete('/imports/:id', validate({ params: idParams }), undoImportController); // Desfaz a importação

export default router;
