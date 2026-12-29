export const diagnosticCodes = Object.freeze([
	'architecture.kernel-dependency',
	'architecture.layer-directory',
	'architecture.module-public-api',
	'architecture.module-public-api-budget',
	'architecture.provider-discovery',
	'architecture.provider-scope',
	'artifact.source-map',
	'budgets.baseline-overage',
	'budgets.css-gzip',
	'budgets.decision-missing',
	'budgets.duplicate-dependency',
	'budgets.javascript-gzip',
	'budgets.unexpected-chunk',
	'consistency.hardcoded-default',
	'dead-code.unused-export',
	'dead-code.unused-file',
	'dead-code.unused-type',
	'dead-code.unwired-slice',
	'e2e.executed-minimum',
	'e2e.missing-reason',
	'e2e.skipped-smoke',
	'e2e.skip-ratio',
	'e2e.threshold-relaxed',
	'e2e.zero-discovered',
	'policy.consistency',
	'policy.effect-duplicate',
	'policy.effect-pair',
	'policy.unknown-key',
	'ssr.browser-global',
	'ssr.cache-leak',
	'ssr.mutable-shared-state',
	'styles.module-name',
	'styles.owner-missing',
	'workspace.decision-headings',
	'workspace.decision-link',
	'workspace.decision-location',
	'workspace.deep-import',
	'workspace.dependency-cycle',
	'workspace.manifest-missing',
	'workspace.microfrontend-contract',
	'workspace.microfrontend-script',
	'workspace.name-missing',
	'workspace.public-entry',
	'workspace.root-registration',
	'workspace.undeclared-dependency',
	'workspace.wildcard-export',
])

const knownCodes = new Set(diagnosticCodes)

export class DiagnosticError extends Error {
	diagnostics

	constructor(diagnostics) {
		super(diagnostics.map((diagnostic) => diagnostic.message).join('\n'))
		this.name = 'DiagnosticError'
		this.diagnostics = Object.freeze(diagnostics.map((diagnostic) => Object.freeze({ ...diagnostic })))
	}
}

export function diagnostic(code, message, repair, file) {
	if (!knownCodes.has(code)) {
		throw new TypeError(`Unknown diagnostic code: ${code}`)
	}
	return {
		code,
		docsUrl: `https://github.com/jst-stack/eslint-plugin/blob/main/docs/cli-diagnostics.md#${code.replaceAll('.', '')}`,
		...(file ? { file } : {}),
		hint: repair,
		id: code,
		message,
		repair,
		severity: 'error',
	}
}

export function fail(diagnosticValue) {
	throw new DiagnosticError([diagnosticValue])
}

