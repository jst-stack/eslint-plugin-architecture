export function validateBudgetLimits(limits) {
	for (const [metric, limit] of Object.entries(limits)) {
		if (!limit || typeof limit !== 'object' || Array.isArray(limit)) {
			throw new TypeError(`performance.budgets.limits.${metric} must be an object.`)
		}
		if (typeof limit.value !== 'number' || !(limit.value > 0)) {
			throw new TypeError(`performance.budgets.limits.${metric}.value must be a positive number.`)
		}
		for (const key of ['decision', 'decisionOwner', 'decisionReason', 'decisionReviewDate']) {
			if (limit[key] === undefined || limit[key] === null) {
				continue
			}
			if (typeof limit[key] !== 'string' || !limit[key].trim()) {
				throw new TypeError(`performance.budgets.limits.${metric}.${key} must be a non-empty string.`)
			}
		}
	}
}

export function validateContracts(contracts) {
	for (const name of ['dataBoundary', 'featureEntry', 'accessibility', 'suppressions']) {
		if (contracts[name].enabled !== true) {
			throw new TypeError(`contracts.${name} is mandatory and cannot be disabled.`)
		}
	}
	if (typeof contracts.ssr.enabled !== 'boolean') {
		throw new TypeError('contracts.ssr.enabled must be boolean.')
	}
	if (!Array.isArray(contracts.featureEntry.forbiddenModules) || contracts.featureEntry.forbiddenModules.some((value) => typeof value !== 'string')) {
		throw new TypeError('contracts.featureEntry.forbiddenModules must be an array of strings.')
	}
	if (typeof contracts.suppressions.file !== 'string' || !contracts.suppressions.file.trim()) {
		throw new TypeError('contracts.suppressions.file must be a non-empty string.')
	}
	if (typeof contracts.dataBoundary.schemaImport !== 'string' || !contracts.dataBoundary.schemaImport.trim()) {
		throw new TypeError('contracts.dataBoundary.schemaImport must be a non-empty string.')
	}
	if (typeof contracts.dataBoundary.mapperSuffix !== 'string' || !contracts.dataBoundary.mapperSuffix.trim()) {
		throw new TypeError('contracts.dataBoundary.mapperSuffix must be a non-empty string.')
	}
}

const E2E_COMMITTED = { maxSkipRatio: 0.1, minExecutedSmoke: 5 }

export function validateE2e(e2e) {
	validateE2eThresholds(e2e)
	for (const [name, profile] of Object.entries(e2e.profiles)) {
		if (typeof profile.enabled !== 'boolean') {
			throw new TypeError(`e2e.profiles.${name}.enabled must be boolean.`)
		}
	}
	if (e2e.profiles.smoke.enabled !== true) {
		throw new TypeError('e2e.profiles.smoke cannot be disabled.')
	}
}

function validateE2eThresholds(e2e) {
	if (!Number.isInteger(e2e.minExecutedSmoke) || e2e.minExecutedSmoke < 1) {
		throw new TypeError('e2e.minExecutedSmoke must be a positive integer.')
	}
	if (typeof e2e.maxSkipRatio !== 'number' || e2e.maxSkipRatio < 0 || e2e.maxSkipRatio > 1) {
		throw new TypeError('e2e.maxSkipRatio must be a number between 0 and 1.')
	}
	const relaxed = e2e.minExecutedSmoke < E2E_COMMITTED.minExecutedSmoke
		|| e2e.maxSkipRatio > E2E_COMMITTED.maxSkipRatio
	if (relaxed && !isNonEmptyString(e2e.decision)) {
		throw new TypeError('e2e.threshold-monotonic: relaxing minExecutedSmoke or maxSkipRatio requires a decision record in e2e.decision.')
	}
}

function isNonEmptyString(value) {
	return typeof value === 'string' && value.trim().length > 0
}

export function validateSourceMaps(sourceMaps) {
	if (typeof sourceMaps.defaultEnabled !== 'boolean') {
		throw new TypeError('sourceMaps.defaultEnabled must be boolean.')
	}
	if (typeof sourceMaps.optInEnv !== 'string' || !sourceMaps.optInEnv.trim()) {
		throw new TypeError('sourceMaps.optInEnv must be a non-empty string.')
	}
}

export function validateEntrySuffixes(suffixes) {
	if (!Array.isArray(suffixes) || !suffixes.length || suffixes.some((value) => typeof value !== 'string' || !value.startsWith('.'))) {
		throw new TypeError('files.entrySuffixes must be a non-empty array of dot-prefixed suffixes.')
	}
}

export function validateCompositionRoot(compositionRoot) {
	if (!Array.isArray(compositionRoot.files) || !compositionRoot.files.length || compositionRoot.files.some((value) => typeof value !== 'string')) {
		throw new TypeError('compositionRoot.files must be a non-empty array of strings.')
	}
}
