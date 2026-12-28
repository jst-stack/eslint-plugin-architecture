import { validateCatalog } from './effectCatalog.lib.mjs'
import {
	validateBudgetLimits,
	validateCompositionRoot,
	validateContracts,
	validateE2e,
	validateEntrySuffixes,
	validateSourceMaps,
} from './policyShapes.lib.mjs'

export const recordPaths = new Set([
	'e2e.profiles',
	'files.roleDirectories',
	'files.sliceDirectories',
	'generator.layers',
	'imports.layers',
	'performance.budgets.limits',
])

export function validateOverrides(value, shape, path = '') {
	for (const [key, entry] of Object.entries(value)) {
		const entryPath = path ? `${path}.${key}` : key
		if (!(key in shape) && !recordPaths.has(path)) {
			throw new TypeError(`Unknown JST policy key: ${entryPath}`)
		}
		if (!(key in shape)) {
			validateRecordEntry(entry, path, entryPath)
			continue
		}
		validateValue(entry, shape[key], entryPath)
	}
}

function validateRecordEntry(value, recordPath, path) {
	if (recordPath === 'files.roleDirectories' || recordPath === 'generator.layers') {
		if (value !== null && typeof value !== 'string') {
			throw new TypeError(`${path} must be a string or null.`)
		}
		return
	}
	if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
		throw new TypeError(`${path} must be an array of strings.`)
	}
}

export function validatePolicy(policy) {
	validatePositiveIntegers(policy.limits, 'limits')
	validateBudgets(policy.performance.budgets)
	validateCatalog(policy.effects.catalog)
	validateContracts(policy.contracts)
	validateE2e(policy.e2e)
	validateSourceMaps(policy.sourceMaps)
	validateEntrySuffixes(policy.files.entrySuffixes)
	validateCompositionRoot(policy.compositionRoot)
	if (!['css', 'scss'].includes(policy.styles.moduleExtension)) {
		throw new TypeError('styles.moduleExtension must be css or scss.')
	}
	validateExceptionExpiry(policy.exceptions)
	validateLayers(policy)
}

function validateBudgets(budgets) {
	const { baselineFile, limits, unexpectedChunks, ...sizeBudgets } = budgets
	validatePositiveIntegers(sizeBudgets, 'performance.budgets')
	if (typeof baselineFile !== 'string' || !baselineFile.trim()) {
		throw new TypeError('performance.budgets.baselineFile must be a non-empty string.')
	}
	validateBudgetLimits(limits)
	if (!Array.isArray(unexpectedChunks) || unexpectedChunks.some(value => typeof value !== 'string')) {
		throw new TypeError('performance.budgets.unexpectedChunks must be an array of strings.')
	}
}

function validateLayers(policy) {
	const layers = new Set(Object.keys(policy.imports.layers))
	for (const layer of Object.values(policy.generator.layers)) {
		if (!layers.has(layer)) {
			throw new TypeError(`generator.layers contains unknown layer: ${layer}`)
		}
	}
	for (const layer of policy.imports.slicedLayers) {
		if (!layers.has(layer)) {
			throw new TypeError(`imports.slicedLayers contains unknown layer: ${layer}`)
		}
	}
	for (const [source, targets] of Object.entries(policy.imports.layers)) {
		for (const target of targets) {
			if (!layers.has(target)) {
				throw new TypeError(`imports.layers.${source} contains unknown layer: ${target}`)
			}
		}
	}
}

export function validatePositiveIntegers(values, path) {
	for (const [name, value] of Object.entries(values)) {
		if (!Number.isInteger(value) || value < 1) {
			throw new TypeError(`${path}.${name} must be a positive integer.`)
		}
	}
}

export function validateExceptionExpiry(exceptions) {
	const today = new Date().toISOString().slice(0, 10)
	for (const exception of exceptions) {
		if (exception.expires && exception.expires < today) {
			throw new TypeError(`JST policy exception expired on ${exception.expires}: ${exception.reason}`)
		}
	}
}

function validateValue(value, expected, path) {
	if (Array.isArray(expected)) {
		if (path === 'exceptions') {
			validateExceptions(value)
			return
		}
		if (path === 'effects.catalog') {
			validateCatalog(value)
			return
		}
		if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
			throw new TypeError(`${path} must be an array of strings.`)
		}
		return
	}
	if (isPlainObject(expected)) {
		assertPlainObject(value, path)
		validateOverrides(value, expected, path)
		return
	}
	if (expected === null) {
		if (value !== null && typeof value !== 'string') {
			throw new TypeError(`${path} must be a string or null.`)
		}
		return
	}
	if (typeof value !== typeof expected) {
		throw new TypeError(`${path} must be ${typeof expected}.`)
	}
}

function validateExceptions(value) {
	if (!Array.isArray(value)) {
		throw new TypeError('exceptions must be an array.')
	}
	const allowedKeys = new Set(['expires', 'files', 'owner', 'reason', 'rules'])
	for (const [index, exception] of value.entries()) {
		assertPlainObject(exception, `exceptions.${index}`)
		for (const key of Object.keys(exception)) {
			if (!allowedKeys.has(key)) {
				throw new TypeError(`Unknown JST policy key: exceptions.${index}.${key}`)
			}
		}
		validateStringArray(exception.files, `exceptions.${index}.files`)
		validateStringArray(exception.rules, `exceptions.${index}.rules`)
		if (typeof exception.reason !== 'string' || !exception.reason.trim()) {
			throw new TypeError(`exceptions.${index}.reason is required.`)
		}
		if (exception.owner !== undefined && typeof exception.owner !== 'string') {
			throw new TypeError(`exceptions.${index}.owner must be a string.`)
		}
		if (exception.expires !== undefined && !/^\d{4}-\d{2}-\d{2}$/u.test(exception.expires)) {
			throw new TypeError(`exceptions.${index}.expires must use YYYY-MM-DD.`)
		}
	}
}

function validateStringArray(value, path) {
	if (!Array.isArray(value) || !value.length || value.some((item) => typeof item !== 'string')) {
		throw new TypeError(`${path} must be a non-empty array of strings.`)
	}
}

export function merge(base, overrides, path = '') {
	const result = { ...base }
	for (const [key, value] of Object.entries(overrides)) {
		const entryPath = path ? `${path}.${key}` : key
		if (isPlainObject(value) && isPlainObject(base[key])) {
			result[key] = recordPaths.has(entryPath) ? { ...base[key], ...value } : merge(base[key], value, entryPath)
		} else {
			result[key] = value
		}
	}
	return result
}

export function deepFreeze(value) {
	for (const entry of Object.values(value)) {
		if (entry && typeof entry === 'object') {
			deepFreeze(entry)
		}
	}
	return Object.freeze(value)
}

export function assertPlainObject(value, path) {
	if (!isPlainObject(value)) {
		throw new TypeError(`${path} must be an object.`)
	}
}

export function isPlainObject(value) {
	if (value === null || typeof value !== 'object') {
		return false
	}
	const prototype = Object.getPrototypeOf(value)
	return prototype === Object.prototype || prototype === null
}
