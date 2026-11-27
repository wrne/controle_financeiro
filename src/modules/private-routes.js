import express from "express";
import {newUserController, meController} from "./users/controllers/users-controllers.js"
import authMiddleware from "./middleware/auth-middleware.js"
import autorizateMiddleware from "./middleware/autorization-middleware.js"
import loggerMiddleware from "./middleware/logger-middleware.js"
import { validate } from "../utils/validate.js"
import { newUserSchema } from "./users/users-schemas.js"

import accountsRoute from "./accounts/routes/accounts-routes.js"
import periodsRoute from "./periods/routes/periods-routes.js"
import recurringRoute from "./recurring/routes/recurring-routes.js"
import budgetRoute from "./budget/routes/budget-routes.js"
import categoriesRoute from "./categories/routes/categories-routes.js"
import categorizationRoute from "./categorization/routes/categorization-routes.js"
import categoryGroupsRoute from "./category-groups/routes/category-groups-routes.js"
import importsRoute from "./imports/routes/imports-routes.js"
import invitesRoute from "./invites/routes/invites-routes.js"
import monthsRoute from "./months/routes/months-routes.js"
import resultsRoute from "./results/routes/results-routes.js"
import summaryRoute from "./summary/routes/summary-routes.js"
import transactionsRoute from "./transactions/routes/transactions-routes.js"

const router = express.Router();

router.use(authMiddleware)	// Middleware de autenticação
router.use(loggerMiddleware)// Middleware de logging

router.use(accountsRoute); // Rotas de Contas
router.use(periodsRoute); // Rotas de Periodos
router.use(recurringRoute); // Lançamentos recorrentes
router.use(budgetRoute); // Rotas de Orçamento (grade anual)
router.use(categorizationRoute); // Regras e classificação automática
router.use(categoryGroupsRoute); // Rotas de Grupos de categorias
router.use(categoriesRoute); // Rotas de Categorias
router.use(importsRoute); // Importação da fatura do cartão
router.use(invitesRoute); // Convites de cadastro (admin)
router.use(monthsRoute); // Meses fechados
router.use(resultsRoute); // Rotas de Resultado
router.use(summaryRoute); // Acompanhamento do mês
router.use(transactionsRoute); // Rotas de Transactions
// router.use(ordersRoute);

router.get('/me', meController); // Usuário logado (nome, login e perfil)
router.post('/newUser', autorizateMiddleware(['admin']), validate({ body: newUserSchema }), newUserController);


export default router;
