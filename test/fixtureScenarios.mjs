import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, resolve } from 'node:path'
import process from 'node:process'
import { checkDeployArtifact } from '../src/checks/artifact.check.mjs'
import { checkBuildBudgets } from '../src/checks/budgets.check.mjs'
import { checkConsistency } from '../src/checks/consistency.check.mjs'
import { checkDeadCode } from '../src/checks/deadCode.check.mjs'
import { checkSsrIsolation } from '../src/checks/ssrIsolation.check.mjs'
import { defineArchitecture } from '../src/index.mjs'

const CHECKS = {
	artifact: checkDeployArtifact,
	budgets: checkBuildBudgets,
	consistency: checkConsistency,
	'dead-code': checkDeadCode,
	ssr: checkSsrIsolation,
}

export async function runScenario(scenario) {
	const check = CHECKS[scenario.check]
	if (!check) {
		throw new Error(`Unknown check: ${scenario.check}`)
	}
	const workspace = await mkdtemp(resolve(await realpath(tmpdir()), 'jst-scenario-'))
	const env = applyEnv(scenario.env ?? {})
	try {
		await writeFiles(workspace, scenario.files ?? {})
		return await evaluate(check, workspace, scenario)
	}
	finally {
		restoreEnv(env)
		await rm(workspace, { force: true, recursive: true })
	}
}

async function evaluate(check, workspace, scenario) {
	const policy = defineArchitecture(scenario.policy ?? {})
	const previous = scenario.previousPolicy ? defineArchitecture(scenario.previousPolicy) : undefined
	const args = scenario.check === 'budgets' ? [workspace, policy, previous] : [workspace, policy]
	try {
		await check(...args)
		return { matched: scenario.expect === 'pass', message: 'check passed' }
	}
	catch (error) {
		return { matched: expectsFailure(scenario, error), message: error.message ?? String(error) }
	}
}

function expectsFailure(scenario, error) {
	if (scenario.expect !== 'fail') {
		return false
	}
	return !scenario.match || new RegExp(scenario.match, 'u').test(error.message ?? String(error))
}

function applyEnv(overrides) {
	const saved = {}
	for (const [key, value] of Object.entries(overrides)) {
		saved[key] = process.env[key]
		process.env[key] = value
	}
	return saved
}

function restoreEnv(saved) {
	for (const [key, value] of Object.entries(saved)) {
		if (value === undefined) {
			delete process.env[key]
			continue
		}
		process.env[key] = value
	}
}

async function writeFiles(root, files) {
	for (const [file, contents] of Object.entries(files)) {
		const target = resolve(root, file)
		await mkdir(dirname(target), { recursive: true })
		await writeFile(target, contents)
	}
}
