import { gzipSync } from 'node:zlib'
import { execFile } from 'node:child_process'
import { readFile, readdir } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'
import { defaultPolicy } from '../configs/defaultPolicy.config.mjs'
import { DiagnosticError, diagnostic } from '../diagnostics/diagnostic.model.mjs'
import { budgetFailures, decisionFailures, legacyFailures } from '../lib/budgetFailures.lib.mjs'

const run = promisify(execFile)

export async function checkBuildBudgets(root = process.cwd(), policy = defaultPolicy, previousPolicy = undefined) {
	const { files, sizes, totals } = await measureAssets(root)
	const report = await buildBudgetReport({ root, policy, sizes, totals })
	const failures = [
		...budgetFailures(report),
		...legacyFailures(totals, policy.performance.budgets, files),
		...(await decisionFailures(root, policy, previousPolicy ?? (await readPreviousPolicy(root)))),
		...duplicateFailures(report.duplicates),
	]
	if (failures.length) {
		throw new DiagnosticError(failures)
	}
	return Object.freeze(report)
}

async function measureAssets(root) {
	const assetsRoot = resolve(root, 'build/client/assets')
	const files = await readdir(assetsRoot)
	const sizes = {}
	const totals = { css: 0, js: 0 }
	for (const file of files) {
		const extension = extname(file).slice(1)
		if (extension in totals) {
			const size = gzipSync(await readFile(resolve(assetsRoot, file))).byteLength
			sizes[file] = size
			totals[extension] += size
		}
	}
	return { files, sizes, totals }
}

async function buildBudgetReport({ root, policy, sizes, totals }) {
	const budgets = policy.performance.budgets
	const limits = budgets.limits
	const baseline = await readBaseline(root, budgets.baselineFile)
	const largest = largestEntry(sizes)
	return {
		duplicates: await duplicateDependencies(root),
		initialCss: measure(totals.css, limits.initialCss, baseline.initialCss),
		initialJs: measure(totals.js, limits.initialJs, baseline.initialJs),
		largestChunk: { file: largest?.file ?? null, limit: limits.largestChunk.value, value: largest?.size ?? 0 },
		perRoute: await perRouteSizes(root, limits.perRoute.value),
		total: measure(totals.css + totals.js, limits.total, baseline.total),
		vendorShare: {
			limit: limits.vendorShare.value,
			ratio: totals.js > 0 ? vendorBytes(sizes) / totals.js : 0,
		},
	}
}

function measure(value, limit, baselineValue) {
	return {
		...(typeof baselineValue === 'number' ? { delta: value - baselineValue } : { delta: 0 }),
		limit: limit.value,
		value,
	}
}

async function readBaseline(root, file) {
	try {
		return JSON.parse(await readFile(resolve(root, file), 'utf8'))
	}
	catch (error) {
		if (error.code === 'ENOENT') {
			return {}
		}
		throw error
	}
}

async function readPreviousPolicy(root) {
	try {
		const { stdout } = await run('git', ['show', 'HEAD:jst.config.ts'], { cwd: root })
		const match = stdout.match(/export default (\{[\s\S]*\})/u)
		if (!match) {
			return undefined
		}
		const source = match[1].replace(/\s+as const\s*$/u, '')
		const overrides = Function(`"use strict"; return (${source})`)()
		const { createPolicy } = await import('../configs/defaultPolicy.config.mjs')
		return createPolicy(overrides)
	}
	catch {
		return undefined
	}
}

async function perRouteSizes(root, limit) {
	const manifestPath = resolve(root, 'build/client/.vite/manifest.json')
	let manifest
	try {
		manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
	}
	catch (error) {
		if (error.code === 'ENOENT') {
			return []
		}
		throw error
	}
	const routes = []
	for (const [route, entry] of Object.entries(manifest)) {
		if (!/route|page/u.test(route)) {
			continue
		}
		routes.push({ limit, route, value: await assetSize(root, entry.file) })
	}
	return routes
}

async function assetSize(root, file) {
	if (typeof file !== 'string' || !file) {
		return 0
	}
	try {
		return gzipSync(await readFile(resolve(root, 'build/client', file))).byteLength
	}
	catch (error) {
		if (error.code === 'ENOENT') {
			return 0
		}
		throw error
	}
}

async function duplicateDependencies(root) {
	const lockPath = resolve(root, 'package-lock.json')
	let lock
	try {
		lock = JSON.parse(await readFile(lockPath, 'utf8'))
	}
	catch (error) {
		if (error.code === 'ENOENT') {
			return []
		}
		throw error
	}
	const versions = new Map()
	for (const [path, entry] of Object.entries(lock.packages ?? {})) {
		const name = path.replace(/^.*node_modules\//u, '')
		if (!name || !entry.version || entry.dev === true || entry.link === true) {
			continue
		}
		const list = versions.get(name) ?? new Set()
		list.add(entry.version)
		versions.set(name, list)
	}
	return [...versions.entries()]
		.filter(([, list]) => list.size > 1)
		.map(([name, list]) => ({ package: name, versions: [...list].sort() }))
		.sort((left, right) => left.package.localeCompare(right.package))
}

function duplicateFailures(duplicates) {
	return duplicates.map((entry) =>
		diagnostic(
			'budgets.duplicate-dependency',
			`${entry.package} resolves to multiple versions: ${entry.versions.join(', ')}.`,
			'Deduplicate the package with npm dedupe or align the ranges.',
			'package-lock.json',
		),
	)
}

function vendorBytes(sizes) {
	return Object.entries(sizes)
		.filter(([file]) => /vendor|node_modules/u.test(file))
		.reduce((sum, [, size]) => sum + size, 0)
}

function largestEntry(sizes) {
	return Object.entries(sizes)
		.map(([file, size]) => ({ file, size }))
		.sort((left, right) => right.size - left.size)[0]
}

