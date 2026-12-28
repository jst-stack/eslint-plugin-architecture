import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'
import { createPolicy, defaultPolicy } from '../configs/defaultPolicy.config.mjs'
import { DiagnosticError, diagnostic } from '../diagnostics/diagnostic.model.mjs'

const DEFAULT_KEYS = ['files.testSuffixes', 'files.entrySuffixes', 'styles.moduleExtension', 'imports.alias', 'imports.publicApiSuffix']

export async function checkConsistency(root = process.cwd(), policy = defaultPolicy) {
	const failures = []
	const overrides = await readPolicyOverrides(root)
	const effective = createPolicy(overrides)
	for (const key of DEFAULT_KEYS) {
		const actual = valueAt(effective, key)
		const declared = valueAt(policy, key)
		if (declared === undefined) {
			continue
		}
		if (JSON.stringify(actual) !== JSON.stringify(declared)) {
			failures.push(
				diagnostic(
					'policy.consistency',
					`Policy ${key} resolves to ${JSON.stringify(actual)} but the loaded policy declares ${JSON.stringify(declared)}.`,
					`Set ${key} once in jst.config.ts and let every consumer read the loaded policy.`,
					'jst.config.ts',
				),
			)
		}
	}
	for (const consumer of await readConsumers(root)) {
		for (const entry of hardcodedDefaults(consumer.text)) {
			failures.push(
				diagnostic(
					'consistency.hardcoded-default',
					`${consumer.path} hardcodes ${entry.key} = ${entry.literal}. Read it from the loaded policy instead.`,
					`Replace the literal in ${consumer.path} with a read of the normalized policy.`,
					consumer.path,
				),
			)
		}
	}
	if (failures.length) {
		throw new DiagnosticError(failures)
	}
	return Object.freeze({ consistent: true, policy: effective })
}

async function readPolicyOverrides(root) {
	const file = resolve(root, 'jst.config.ts')
	try {
		const source = await readFile(file, 'utf8')
		const match = source.match(/export default (\{[\s\S]*\})/u)
		if (!match) {
			return {}
		}
		return Function(`"use strict"; return (${match[1].replace(/\s+as const\s*$/u, '')})`)()
	}
	catch (error) {
		if (error.code === 'ENOENT') {
			return {}
		}
		throw error
	}
}

async function readConsumers(root) {
	const candidates = ['src/configs/loadPolicy.config.mjs', 'src/shared/lib/policy.lib.ts']
	const consumers = []
	for (const path of candidates) {
		try {
			consumers.push({ path, text: await readFile(resolve(root, path), 'utf8') })
		}
		catch (error) {
			if (error.code !== 'ENOENT') {
				throw error
			}
		}
	}
	return consumers
}

function hardcodedDefaults(text) {
	const patterns = [
		{ key: 'files.testSuffixes', pattern: /testSuffixes:\s*\[(?<literal>[^\]]*)\]/gu },
		{ key: 'styles.moduleExtension', pattern: /moduleExtension:\s*'(?<literal>[a-z]+)'/gu },
		{ key: 'imports.alias', pattern: /alias:\s*'(?<literal>[^']*)'/gu },
	]
	const found = []
	for (const { key, pattern } of patterns) {
		for (const match of text.matchAll(pattern)) {
			found.push({ key, literal: match.groups.literal })
		}
	}
	return found
}

function valueAt(value, path) {
	return path.split('.').reduce((current, key) => current?.[key], value)
}

