import express from "express";
import { createInviteController, getInvitesController, deleteInviteController } from "../controllers/invites-controller.js"
import autorizateMiddleware from "../../middleware/autorization-middleware.js"
import { validate, idParams } from "../../../utils/validate.js"

// Convites de cadastro: só admin.
const router = express.Router();
const adminOnly = autorizateMiddleware(['admin'])

router.get('/invites', adminOnly, getInvitesController); // Convites do admin, com a situação
router.post('/invites', adminOnly, createInviteController); // Gera convite (o código só aparece nesta resposta)
router.delete('/invites/:id', adminOnly, validate({ params: idParams }), deleteInviteController); // Revoga convite não usado

export default router;
