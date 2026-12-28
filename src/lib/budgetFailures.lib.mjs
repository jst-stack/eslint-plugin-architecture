import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { diagnostic } from '../diagnostics/diagnostic.model.mjs'

export function budgetFailures(report) {
	const failures = []
	if (report.initialCss.value > report.initialCss.limit) {
		failures.push(
			diagnostic(
				'budgets.css-gzip',
				`CSS gzip budget exceeded: ${report.initialCss.value} > ${report.initialCss.limit} bytes.`,
				'Remove or split CSS, or raise performance.budgets.limits.initialCss with a decision record in jst.config.ts.',
			),
		)
	}
	if (report.initialJs.value > report.initialJs.limit) {
		failures.push(
			diagnostic(
				'budgets.javascript-gzip',
				`JavaScript gzip budget exceeded: ${report.initialJs.value} > ${report.initialJs.limit} bytes.`,
				'Remove or split JavaScript, or raise performance.budgets.limits.initialJs with a decision record in jst.config.ts.',
			),
		)
	}
	if (report.total.value > report.total.limit) {
		failures.push(
			diagnostic(
				'budgets.javascript-gzip',
				`Total build budget exceeded: ${report.total.value} > ${report.total.limit} bytes.`,
				'Shrink the bundle or raise performance.budgets.limits.total with a decision record.',
			),
		)
	}
	if (report.largestChunk.value > report.largestChunk.limit) {
		failures.push(
			diagnostic(
				'budgets.unexpected-chunk',
				`Largest chunk ${report.largestChunk.file} is ${report.largestChunk.value} bytes, above ${report.largestChunk.limit}.`,
				'Split the chunk or raise performance.budgets.limits.largestChunk with a decision record.',
				report.largestChunk.file ?? undefined,
			),
		)
	}
	if (report.vendorShare.ratio > report.vendorShare.limit) {
		failures.push(
			diagnostic(
				'budgets.unexpected-chunk',
				`Vendor share ${report.vendorShare.ratio.toFixed(2)} is above ${report.vendorShare.limit}.`,
				'Reduce third-party code in the initial bundle or raise performance.budgets.limits.vendorShare with a decision record.',
			),
		)
	}
	for (const route of report.perRoute) {
		if (route.value > route.limit) {
			failures.push(
				diagnostic(
					'budgets.unexpected-chunk',
					`Route ${route.route} is ${route.value} bytes, above ${route.limit}.`,
					'Split the route or raise performance.budgets.limits.perRoute with a decision record.',
				),
			)
		}
	}
	return failures
}

export function legacyFailures(totals, budgets, files) {
	const failures = []
	if (totals.css > budgets.gzipCssBytes) {
		failures.push(
			diagnostic(
				'budgets.css-gzip',
				`CSS gzip budget exceeded: ${totals.css} > ${budgets.gzipCssBytes} bytes.`,
				'Remove or split CSS, or deliberately revise performance.budgets.gzipCssBytes in jst.config.ts.',
			),
		)
	}
	if (totals.js > budgets.gzipJavaScriptBytes) {
		failures.push(
			diagnostic(
				'budgets.javascript-gzip',
				`JavaScript gzip budget exceeded: ${totals.js} > ${budgets.gzipJavaScriptBytes} bytes.`,
				'Remove or split JavaScript, or deliberately revise performance.budgets.gzipJavaScriptBytes in jst.config.ts.',
			),
		)
	}
	const unexpected = files.filter((file) => budgets.unexpectedChunks.some((pattern) => file.includes(pattern)))
	if (unexpected.length) {
		failures.push(
			diagnostic(
				'budgets.unexpected-chunk',
				`Unexpected build chunks: ${unexpected.join(', ')}`,
				'Remove the unexpected dependency or revise performance.budgets.unexpectedChunks in jst.config.ts.',
			),
		)
	}
	return failures
}

export async function decisionFailures(root, policy, previousPolicy) {
	if (!previousPolicy) {
		return []
	}
	const failures = []
	const previous = previousPolicy.performance.budgets.limits
	const limits = policy.performance.budgets.limits
	for (const [metric, limit] of Object.entries(limits)) {
		const before = previous[metric]?.value
		if (typeof before !== 'number' || limit.value <= before) {
			continue
		}
		const missing = ['decisionOwner', 'decisionReason', 'decisionReviewDate'].filter((key) => !limit[key])
		const decision = limit.decision ? await readDecision(root, policy.architecture.decisionDirectory, limit.decision) : undefined
		if (missing.length > 0 || (limit.decision && !decision?.complete)) {
			failures.push(
				diagnostic(
					'budgets.decision-missing',
					`performance.budgets.limits.${metric} raised from ${before} to ${limit.value} without a complete decision record.`,
					'Add decisionOwner, decisionReason and decisionReviewDate to the limit plus a decision file with owner, reason and review date.',
					'jst.config.ts',
				),
			)
		}
	}
	return failures
}

async function readDecision(root, directory, name) {
	try {
		const text = await readFile(resolve(root, directory, name), 'utf8')
		return {
			complete: /owner/iu.test(text) && /reason/iu.test(text) && /review/iu.test(text),
		}
	}
	catch (error) {
		if (error.code === 'ENOENT') {
			return { complete: false }
		}
		throw error
	}
}

