import express from "express";
import {
	getAllRecurringController,
	getRecurringController,
	createRecurringController,
	updateRecurringController,
	deleteRecurringController,
	setRecurringAmountController,
	getOccurrencesController,
	launchRecurringController,
	launchAllRecurringController,
	setRecurringSkipController,
	stopRecurringController
} from "../controllers/recurring-controller.js"
import { validate, idParams } from "../../../utils/validate.js"
import {
	createRecurringSchema, updateRecurringSchema, recurringAmountSchema, monthQuery, launchSchema, launchAllSchema, skipSchema
} from "../recurring-schemas.js"

const router = express.Router();

router.get('/recurring', getAllRecurringController); // Recorrentes, com o histórico de valores e o valor do mês atual
router.get('/recurring/occurrences', validate({ query: monthQuery }), getOccurrencesController); // Ocorrências do mês: a lançar, lançadas e puladas
router.post('/recurring/launch-all', validate({ body: launchAllSchema }), launchAllRecurringController); // Lança todas as a lançar do mês
router.get('/recurring/:id', validate({ params: idParams }), getRecurringController); // Consulta específica
router.post('/recurring', validate({ body: createRecurringSchema }), createRecurringController); // Criação (com o primeiro valor)
router.put('/recurring/:id', validate({ params: idParams, body: updateRecurringSchema }), updateRecurringController); // Atualização (envie apenas os campos a alterar)
router.delete('/recurring/:id', validate({ params: idParams }), deleteRecurringController); // Exclusão (só se nunca foi lançado)
router.put('/recurring/:id/amount', validate({ params: idParams, body: recurringAmountSchema }), setRecurringAmountController); // Reajuste a partir de um mês
router.post('/recurring/:id/launch', validate({ params: idParams, body: launchSchema }), launchRecurringController); // Lança a ocorrência de um mês
router.post('/recurring/:id/stop', validate({ params: idParams, body: launchAllSchema }), stopRecurringController); // Para de repetir a partir de um mês (sem lançamentos antes, exclui)
router.put('/recurring/:id/skip', validate({ params: idParams, body: skipSchema }), setRecurringSkipController); // Pula (ou volta a prever) um mês

export default router;
