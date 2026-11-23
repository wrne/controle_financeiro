import express from "express";
import { getMonthsController, setMonthController } from "../controllers/months-controller.js"
import { validate } from "../../../utils/validate.js"
import { yearParams } from "../../budget/budget-schemas.js"
import { monthParams, setMonthSchema } from "../months-schemas.js"

const router = express.Router();

router.get('/months/:year', validate({ params: yearParams }), getMonthsController); // Meses do ano: fechado e pendentes
router.put('/months/:year/:month', validate({ params: monthParams, body: setMonthSchema }), setMonthController); // Fechar ou reabrir o mês

export default router;
