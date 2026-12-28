import { strict as assert } from 'node:assert'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { test } from 'node:test'
import { checkConsistency } from '../src/checks/consistency.check.mjs'
import { createPolicy } from '../src/configs/defaultPolicy.config.mjs'

const CONSUMERS = [
	'src/configs/loadPolicy.config.mjs',
	'src/shared/lib/policy.lib.ts',
]

test('reports consumers that hardcode a default instead of reading the loaded policy', async () => {
	const root = await mkdtemp(resolve(tmpdir(), 'jst-consistency-'))
	try {
		await mkdir(resolve(root, 'src/configs'), { recursive: true })
		await mkdir(resolve(root, 'src/shared/lib'), { recursive: true })
		await writeFile(resolve(root, 'jst.config.ts'), 'export default {}\n')
		const policy = createPolicy({})
		const clean = await checkConsistency(root, policy)
		assert.equal(clean.consistent, true)
		await writeFile(resolve(root, CONSUMERS[1]), "export const options = { alias: '@/' }\n")
		await assert.rejects(() => checkConsistency(root, policy), /hardcodes imports\.alias/u)
		await writeFile(resolve(root, CONSUMERS[1]), 'export const options = { alias: policy.imports.alias }\n')
		await writeFile(resolve(root, CONSUMERS[0]), 'export const loadPolicy = () => policy\n')
		const readsPolicy = await checkConsistency(root, policy)
		assert.equal(readsPolicy.consistent, true)
		for (const consumer of CONSUMERS) {
			assert.match(await readFile(resolve(root, consumer), 'utf8'), /policy/u)
		}
	}
	finally {
		await rm(root, { force: true, recursive: true })
	}
})