import {newUser, authUser, getMe} from "../services/user-services.js"
import { logInfo } from '../../../utils/logger.js';

export async function newUserController(req, res) {
	
	try {
		const usersAdded = await newUser(req.body)
		if (usersAdded < 1)
			throw new Error("User include failed ");
		
		logInfo(`User ${req.body.login} added successful`)
		res.success(null,'user added successful.')
		
	} catch (error) {
		
		res.error(500,error,'User adding failed.');
	}
	
}

export async function authUserController(req, res) {

	try {

		res.success(await authUser(req.body), 'User successful autenticated.')

	} catch (error) {

		res.error(401, error, `User autentication failed`)

	}

}

export async function meController(req, res) {

	try {

		res.success(await getMe(req.user), 'consult proceed successful.')

	} catch (error) {

		res.error(400, error, 'Failure on getting user')

	}

}
