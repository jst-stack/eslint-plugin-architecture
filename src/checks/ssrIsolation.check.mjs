import { readdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'
import { defaultPolicy } from '../configs/defaultPolicy.config.mjs'
import { DiagnosticError, diagnostic } from '../diagnostics/diagnostic.model.mjs'

const BROWSER_GLOBALS = ['document', 'localStorage', 'navigator', 'sessionStorage', 'window']
const MUTABLE_SHARED = /export let\s+\w+/u

export async function checkSsrIsolation(root = process.cwd(), policy = defaultPolicy) {
	if (!policy.contracts.ssr.enabled) {
		return Object.freeze({ enabled: false, findings: [] })
	}
	const findings = []
	for (const file of await collectSourceFiles(resolve(root, 'src'))) {
		findings.push(...(await inspectFile(file)))
	}
	if (findings.length) {
		throw new DiagnosticError(findings)
	}
	return Object.freeze({ enabled: true, findings })
}

async function inspectFile(file) {
	const source = await readFile(file, 'utf8')
	return [...browserGlobalFindings(file, source), ...sharedStateFindings(file, source), ...containerFindings(file, source)]
}

function browserGlobalFindings(file, source) {
	if (!/server/iu.test(file)) {
		return []
	}
	return BROWSER_GLOBALS.filter(name => new RegExp(`\\b${name}\\b`, 'u').test(source)).map(name =>
		diagnostic(
			'ssr.browser-global',
			`Server module references the browser global "${name}". Guard it or move it into a client-only adapter.`,
			'Move the browser access behind a client adapter and read it only after hydration.',
			file,
		),
	)
}

function sharedStateFindings(file, source) {
	if (!/shared/iu.test(file) || !MUTABLE_SHARED.test(source)) {
		return []
	}
	return [
		diagnostic(
			'ssr.mutable-shared-state',
			'Shared module exports mutable state; a server render leaks it across requests.',
			'Create the value per request in the composition root and pass it down.',
			file,
		),
	]
}

function containerFindings(file, source) {
	if (!/container\.[jt]s$/u.test(file) || !/^(?!.*perRequest).*new\s+\w+/mu.test(source)) {
		return []
	}
	return [
		diagnostic(
			'ssr.cache-leak',
			'Container module builds state at module scope; a server process would cache it across requests.',
			'Build the container per request inside the request handler.',
			file,
		),
	]
}

async function collectSourceFiles(directory) {
	let entries
	try {
		entries = await readdir(directory, { withFileTypes: true })
	}
	catch (error) {
		if (error.code === 'ENOENT') {
			return []
		}
		throw error
	}
	const files = []
	for (const entry of entries) {
		const path = resolve(directory, entry.name)
		if (entry.isDirectory()) {
			files.push(...(await collectSourceFiles(path)))
			continue
		}
		if (/\.(?:js|mjs|ts|tsx)$/u.test(entry.name)) {
			files.push(path)
		}
	}
	return files
}

