import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'

export const EXCEPTIONS_FILE = 'jst-exceptions.json'
const REQUIRED_FIELDS = ['rule', 'file', 'owner', 'reason', 'expiresAt']
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u

export class ExceptionRecordError extends Error {
	constructor(message) {
		super(message)
		this.name = 'ExceptionRecordError'
	}
}

export function validateExceptionRecord(record, index = 0) {
	const path = `exceptions.${index}`
	if (!record || typeof record !== 'object' || Array.isArray(record)) {
		throw new ExceptionRecordError(`${path} must be an object.`)
	}
	requireFields(record, path)
	requireScopedFile(record, path)
	requireDate(record, path)
	return Object.freeze({ ...record })
}

function requireFields(record, path) {
	for (const field of REQUIRED_FIELDS) {
		if (typeof record[field] !== 'string' || !record[field].trim()) {
			throw new ExceptionRecordError(`${path}.${field} is required.`)
		}
	}
}

function requireScopedFile(record, path) {
	if (record.file === '**' || record.file === '*' || record.file === '') {
		throw new ExceptionRecordError(`${path}.file cannot be a file-wide or config-wide disable.`)
	}
}

function requireDate(record, path) {
	if (!ISO_DATE.test(record.expiresAt) || Number.isNaN(Date.parse(record.expiresAt))) {
		throw new ExceptionRecordError(`${path}.expiresAt must be a YYYY-MM-DD date.`)
	}
}

export function exceptionState(record, today = todayIso()) {
	if (record.expiresAt < today) {
		return 'expired'
	}
	return record.expiresAt === today ? 'expiring' : 'active'
}

export function normalizeExceptions(records, today = todayIso()) {
	if (!Array.isArray(records)) {
		throw new ExceptionRecordError('jst-exceptions.json must contain an array of exception records.')
	}
	return records.map((record, index) => {
		const validated = validateExceptionRecord(record, index)
		return Object.freeze({ ...validated, state: exceptionState(validated, today) })
	})
}

export async function loadExceptions(root = process.cwd(), fileName = EXCEPTIONS_FILE) {
	let raw
	try {
		raw = await readFile(resolve(root, fileName), 'utf8')
	}
	catch (error) {
		if (error.code === 'ENOENT') {
			return Object.freeze([])
		}
		throw error
	}
	return Object.freeze(normalizeExceptions(JSON.parse(raw)))
}

export function matchException(exception, rule, file) {
	if (exception.rule !== rule) {
		return false
	}
	return globMatch(exception.file, file)
}

export function globMatch(pattern, file) {
	if (pattern === file) {
		return true
	}
	const expression = pattern
		.replaceAll('.', '\\.')
		.replaceAll('**', '.*')
		.replaceAll('*', '[^/]*')
	return new RegExp(`^${expression}$`, 'u').test(file)
}

export function exceptionsFor(records, rule, file) {
	return records.filter((record) => matchException(record, rule, file))
}

export function expiredExceptions(records, today = todayIso()) {
	return records.filter((record) => exceptionState(record, today) === 'expired')
}

function todayIso() {
	return new Date().toISOString().slice(0, 10)
}

