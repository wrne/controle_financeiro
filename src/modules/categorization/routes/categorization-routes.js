import express from "express";
import {
	getRulesController,
	createRuleController,
	updateRuleController,
	deleteRuleController,
	autoCategorizeController
} from "../controllers/categorization-controller.js"
import { validate, idParams } from "../../../utils/validate.js"
import { createRuleSchema, updateRuleSchema, autoCategorizeSchema } from "../categorization-schemas.js"

const router = express.Router();

router.get('/categorization-rules', getRulesController); // Regras explícitas (com quantos lançamentos pegam)
router.post('/categorization-rules', validate({ body: createRuleSchema }), createRuleController); // Criação
router.put('/categorization-rules/:id', validate({ params: idParams, body: updateRuleSchema }), updateRuleController); // Atualização
router.delete('/categorization-rules/:id', validate({ params: idParams }), deleteRuleController); // Exclusão
router.post('/transactions/auto-categorize', validate({ body: autoCategorizeSchema }), autoCategorizeController); // Classifica pendentes pelo histórico e regras

export default router;
