import express from "express";
import { getMonthSummaryController } from "../controllers/summary-controller.js"
import { validate } from "../../../utils/validate.js"
import { monthParams } from "../../months/months-schemas.js"

const router = express.Router();

router.get('/summary/:year/:month', validate({ params: monthParams }), getMonthSummaryController); // Orçado × realizado × saldo do mês de caixa

export default router;
