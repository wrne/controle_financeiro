import multer from 'multer'
import { AppError } from './app-error.js'

// Upload de um arquivo (multipart/form-data) em memória, com limite de tamanho. O conteúdo nunca vai para log
// (o logger-middleware roda antes do multer e só vê o corpo JSON).

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024

const upload = multer({
	storage: multer.memoryStorage(),
	limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 10, parts: 12, fieldSize: 1024 },
	fileFilter(req, file, cb) {
		if (/\.xlsx$/i.test(file.originalname)) return cb(null, true)
		cb(new AppError(400, 'only .xlsx files are accepted'))
	}
})

/** Nome do arquivo em UTF-8 (o multer entrega em latin1), sem caminho e com até 200 caracteres. */
export function uploadedFileName(file) {
	const name = Buffer.from(file.originalname, 'latin1').toString('utf8')
	return name.split(/[\\/]/).pop().replace(/[\u0000-\u001f]/g, '').slice(0, 200) || 'fatura.xlsx'
}

/** Middleware: exige um arquivo no campo `field` e traduz os erros do multer em respostas 400/413. */
export function singleFile(field) {
	const handler = upload.single(field)
	return (req, res, next) => {
		handler(req, res, (err) => {
			if (err instanceof multer.MulterError) {
				const tooLarge = err.code === 'LIMIT_FILE_SIZE'
				const status = tooLarge ? 413 : 400
				return res.error(status, new AppError(status, tooLarge ? 'file too large (max 2 MB)' : `invalid upload (${err.code})`), 'Invalid request')
			}
			if (err) return res.error(400, err instanceof AppError ? err : new AppError(400, 'invalid upload'), 'Invalid request')
			if (!req.file) return res.error(400, new AppError(400, `file is required (field "${field}")`), 'Invalid request')
			next()
		})
	}
}
