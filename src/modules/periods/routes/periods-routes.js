import express from "express";
import { getAllPeriodsController, getPeriodController } from "../controllers/periods-controller.js"
import { validate, idParams } from "../../../utils/validate.js"
import { periodFilters } from "../periods-schemas.js"

const router = express.Router();

router.get('/periods', validate({ query: periodFilters }), getAllPeriodsController); // Faturas (?accountId= &year=)
router.get('/periods/:id', validate({ params: idParams }), getPeriodController); // Consulta específica

export default router;
