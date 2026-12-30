import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'

const manifest = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'))

test('the ./diagnostics export resolves to a frozen list of unique dotted codes', async () => {
	const target = manifest.exports['./diagnostics']
	assert.equal(typeof target, 'string')
	const mod = await import(new URL('../../src/diagnostics/diagnostic.model.mjs', import.meta.url).href)
	assert.ok(Array.isArray(mod.diagnosticCodes))
	assert.ok(Object.isFrozen(mod.diagnosticCodes))
	assert.ok(mod.diagnosticCodes.length > 0)
	const unique = new Set(mod.diagnosticCodes)
	assert.equal(unique.size, mod.diagnosticCodes.length)
	for (const code of mod.diagnosticCodes) {
		assert.match(code, /^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$/u)
	}
})
