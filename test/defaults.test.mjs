import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { createPolicy, defaultPolicy } from '../src/configs/defaultPolicy.config.mjs'

const MANDATORY = ['accessibility', 'dataBoundary', 'featureEntry', 'suppressions']

test('every mandatory contract is enabled by default', () => {
	for (const name of MANDATORY) {
		assert.equal(defaultPolicy.contracts[name].enabled, true, `contracts.${name} must default to enabled`)
	}
})

test('a mandatory contract cannot be disabled', () => {
	for (const name of MANDATORY) {
		assert.throws(
			() => createPolicy({ contracts: { [name]: { enabled: false } } }),
			/mandatory and cannot be disabled/u,
		)
	}
})

test('the e2e smoke profile cannot be disabled', () => {
	assert.equal(defaultPolicy.e2e.profiles.smoke.enabled, true)
	assert.throws(() => createPolicy({ e2e: { profiles: { smoke: { enabled: false } } } }), /smoke cannot be disabled/u)
})

test('source maps default to disabled with an explicit opt-in', () => {
	assert.equal(defaultPolicy.sourceMaps.defaultEnabled, false)
	assert.ok(defaultPolicy.sourceMaps.optInEnv.length > 0)
})

test('no policy key carries a baseline or pre-recorded allowance', () => {
	const serialized = JSON.stringify(defaultPolicy)
	assert.doesNotMatch(serialized, /"baseline"\s*:/u)
	assert.doesNotMatch(serialized, /"waiver"/u)
	assert.doesNotMatch(serialized, /"ratchet"/u)
	assert.doesNotMatch(serialized, /"allowExisting"/u)
})

test('the default policy is frozen at every level', () => {
	assert.equal(Object.isFrozen(defaultPolicy), true)
	assert.equal(Object.isFrozen(defaultPolicy.contracts), true)
	assert.equal(Object.isFrozen(defaultPolicy.effects.catalog), true)
})
