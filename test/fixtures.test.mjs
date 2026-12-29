import { strict as assert } from 'node:assert'
import { readdir, readFile } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { Linter } from 'eslint'
import tseslint from '@typescript-eslint/parser'
import plugin from '../src/index.mjs'
import { runScenario } from './fixtureScenarios.mjs'

const fixturesRoot = resolve(dirname(fileURLToPath(import.meta.url)), 'fixtures')
const linter = new Linter({ configType: 'flat' })

const config = [
	{
		files: ['**/*.{ts,tsx}'],
		languageOptions: {
			ecmaVersion: 'latest',
			parser: tseslint,
			parserOptions: { ecmaFeatures: { jsx: true } },
			sourceType: 'module',
		},
		plugins: { jst: plugin },
		rules: Object.fromEntries(Object.keys(plugin.rules).map((name) => [`jst/${name}`, 'error'])),
	},
]

test('every architecture rule has at least one fixture', async () => {
	const coverage = await ruleCoverage()
	const uncovered = Object.keys(plugin.rules).filter((name) => !coverage.has(name))
	assert.deepEqual(uncovered, [], `Rules without a fixture: ${uncovered.join(', ')}`)
})

test('every fixture produces its declared outcome', async () => {
	for (const family of await collectFamilies(fixturesRoot)) {
		for (const entry of await readExpected(family)) {
			await assertCase(family, entry)
		}
	}
})

test('every scenario fixture produces its declared outcome', async () => {
	for (const scenario of await collectScenarios(fixturesRoot)) {
		const result = await runScenario(scenario.entry)
		assert.ok(
			result.matched,
			`${scenario.path}: expected ${scenario.entry.expect} but observed ${result.message}`,
		)
	}
})

test('the corpus manifest lists every fixture family', async () => {
	const manifest = JSON.parse(await readFile(join(fixturesRoot, 'corpus.json'), 'utf8'))
	const declared = manifest.families.map((family) => family.name).sort()
	const present = [...new Set([
		...(await collectFamilies(fixturesRoot)),
		...(await collectScenarioFamilies(fixturesRoot)),
	])].map((family) => family.slice(fixturesRoot.length + 1)).sort()
	assert.deepEqual(present, declared)
	for (const family of manifest.families) {
		for (const rule of family.rules) {
			assert.ok(rule in plugin.rules, `${family.name}: unknown rule ${rule}`)
		}
	}
})

test('reports rule coverage for every rule', async () => {
	const coverage = await ruleCoverage()
	const report = Object.keys(plugin.rules)
		.sort()
		.map((name) => `${name}: ${coverage.get(name) ?? 0} fixture(s)`)
	assert.equal(report.length, Object.keys(plugin.rules).length)
	for (const line of report) {
		assert.match(line, /: \d+ fixture\(s\)$/u)
	}
})

async function ruleCoverage() {
	const coverage = new Map()
	for (const family of await collectFamilies(fixturesRoot)) {
		for (const entry of await readExpected(family)) {
			coverage.set(entry.rule, (coverage.get(entry.rule) ?? 0) + 1)
		}
	}
	return coverage
}

async function assertCase(family, entry) {
	const inputs = await resolveInputs(family, entry)
	assert.ok(inputs.length > 0, `Fixture family has no input: ${family}`)
	for (const input of inputs) {
		const messages = linter.verify(input.code, config, { filename: input.filename })
		const ruleMessages = messages.filter((message) => message.ruleId === `jst/${entry.rule}`)
		const actual = ruleMessages.length > 0 ? 'error' : 'allowed'
		assert.equal(
			actual,
			entry.outcome,
			`${family}: ${entry.rule} expected ${entry.outcome} but observed ${actual} (${input.filename})`,
		)
	}
}

async function resolveInputs(family, entry) {
	if (typeof entry.input === 'string') {
		return [{ code: entry.input, filename: entry.filename ?? 'src/shared/lib/input.ts' }]
	}
	const code = await readFile(join(family, entry.file), 'utf8')
	const filename = entry.filename ?? (entry.file.includes('/') ? entry.file : `src/shared/lib/${entry.file}`)
	return [{ code, filename }]
}

async function collectScenarios(root, base = root) {
	const entries = await readdir(root, { withFileTypes: true })
	const scenarios = []
	for (const entry of entries) {
		if (!entry.isDirectory()) {
			continue
		}
		const path = join(root, entry.name)
		const scenario = await readScenario(path, base)
		if (scenario) {
			scenarios.push(scenario)
			continue
		}
		scenarios.push(...(await collectScenarios(path, base)))
	}
	return scenarios.sort((left, right) => left.path.localeCompare(right.path))
}

async function readScenario(path, root) {
	try {
		const entry = JSON.parse(await readFile(join(path, 'case.json'), 'utf8'))
		return { entry, path: path.slice(root.length + 1).split(sep).join('/') }
	}
	catch (error) {
		if (error.code !== 'ENOENT') {
			throw error
		}
		return undefined
	}
}

async function collectScenarioFamilies(root) {
	const entries = await readdir(root, { withFileTypes: true })
	const families = []
	for (const entry of entries) {
		if (!entry.isDirectory()) {
			continue
		}
		const path = join(root, entry.name)
		if (await hasScenarios(path)) {
			families.push(path)
		}
	}
	return families
}

async function hasScenarios(root) {
	const entries = await readdir(root, { withFileTypes: true })
	for (const entry of entries) {
		if (!entry.isDirectory()) {
			continue
		}
		const path = join(root, entry.name)
		if (await hasFile(path, 'case.json')) {
			return true
		}
		if (await hasScenarios(path)) {
			return true
		}
	}
	return false
}

async function hasFile(path, name) {
	try {
		await readFile(join(path, name), 'utf8')
		return true
	}
	catch {
		return false
	}
}

async function collectFamilies(root) {
	const entries = await readdir(root, { withFileTypes: true })
	const families = []
	for (const entry of entries) {
		if (!entry.isDirectory()) {
			continue
		}
		const path = join(root, entry.name)
		if (await hasExpected(path)) {
			families.push(path)
			continue
		}
		families.push(...(await collectFamilies(path)))
	}
	return families.sort()
}

async function hasExpected(path) {
	try {
		await readFile(join(path, 'expected.json'), 'utf8')
		return true
	}
	catch {
		return false
	}
}

async function readExpected(family) {
	const raw = JSON.parse(await readFile(join(family, 'expected.json'), 'utf8'))
	const entries = Array.isArray(raw) ? raw : [raw]
	for (const entry of entries) {
		assert.ok(typeof entry.rule === 'string' && entry.rule.length > 0, `${family}: rule is required`)
		assert.ok(['allowed', 'error', 'warning'].includes(entry.outcome), `${family}: unknown outcome ${entry.outcome}`)
	}
	return entries
}

test('every audit case is mapped to a fixture with a declared outcome', async () => {
	const manifest = JSON.parse(await readFile(join(fixturesRoot, 'audit-cases.json'), 'utf8'))
	assert.equal(manifest.cases.length, 14)
	const scenarios = new Set((await collectScenarios(fixturesRoot)).map(scenario => scenario.path))
	for (const auditCase of manifest.cases) {
		if (auditCase.external) {
			assert.ok(auditCase.external.length > 0, `${auditCase.id} must name a covering test`)
			continue
		}
		if (auditCase.scenario) {
			assert.ok(
				scenarios.has(`${auditCase.family}/${auditCase.scenario}`),
				`${auditCase.id} points at a missing scenario ${auditCase.family}/${auditCase.scenario}`,
			)
			continue
		}
		const entries = await readExpected(join(fixturesRoot, auditCase.family))
		const matched = entries.some(
			entry => entry.rule === auditCase.rule && entry.outcome === auditCase.outcome,
		)
		assert.ok(matched, `${auditCase.id} has no ${auditCase.outcome} fixture in ${auditCase.family}`)
	}
})
