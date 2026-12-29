import { createPolicy } from '../configs/defaultPolicy.config.mjs'
import { matchesPackage } from '../lib/packageName.lib.mjs'
import { getProjectPath } from '../lib/path.lib.mjs'

export const effectsAtBoundary = {
	meta: {
		docs: {
			description: 'Keep browser and network effects behind adapters.',
			recommended: true,
			url: 'https://github.com/jst-stack/eslint-plugin-architecture/blob/main/docs/rules/effects-at-boundary.md',
		},
		messages: {
			effect: 'Move {{effect}} access behind an entity repository or shared infrastructure adapter and inject its narrow port.',
		},
		schema: [{ type: 'object' }],
		type: 'problem',
	},
	create(context) {
		const policy = createEffectPolicy(context.options[0])
		const path = getProjectPath(context.filename)
		if (isEffectBoundary(path, policy)) {
			return {}
		}
		const report = (node, effect) => context.report({ data: { effect }, messageId: 'effect', node })
		const isGlobal = (node) => isUnshadowed(context, node)

		return {
			CallExpression(node) {
				for (const entry of policy.calls) {
					if (matchesCall(node, entry) && isUnshadowed(context, node.callee.type === 'MemberExpression' ? node.callee.object : node.callee)) {
						report(node, entry.name)
					}
				}
			},
			ImportExpression(node) {
				reportEffectPackage(node, node.source?.value, report, policy)
			},
			ImportDeclaration(node) {
				reportEffectPackage(node, node.source.value, report, policy)
			},
			MemberExpression(node) {
				for (const entry of policy.members) {
					if (matchesMember(node, entry) && isGlobal(node.object)) {
						report(node, entry.name)
					}
				}
			},
			NewExpression(node) {
				if (node.callee.type === 'Identifier' && policy.constructors.has(node.callee.name) && isGlobal(node.callee)) {
					report(node, node.callee.name)
				}
			},
		}
	},
}

function matchesCall(node, entry) {
	const callee = node.callee
	if (entry.kind === 'global') {
		return callee.type === 'Identifier' && callee.name === entry.name
	}
	if (entry.kind === 'method') {
		if (entry.object === 'target') {
			return callee.type === 'MemberExpression' && callee.property.type === 'Identifier' && callee.property.name === entry.name
		}
		return (
			callee.type === 'MemberExpression' &&
			callee.object.type === 'Identifier' &&
			callee.object.name === entry.object &&
			callee.property.type === 'Identifier' &&
			callee.property.name === entry.acquisition
		)
	}
	return false
}

function matchesMember(node, entry) {
	if (node.object.type !== 'Identifier') {
		return false
	}
	if (entry.kind === 'global' && entry.name === node.object.name) {
		return true
	}
	if (entry.kind === 'global' && entry.name.includes('.')) {
		const [object, property] = entry.name.split('.')
		return node.object.name === object && node.property.type === 'Identifier' && node.property.name === property
	}
	if (entry.kind === 'method' && entry.object === node.object.name && node.property.type === 'Identifier') {
		return entry.acquisition === node.property.name || entry.release === node.property.name
	}
	return false
}

function isEffectBoundary(path, policy) {
	if (policy.compositionRoot.has(path)) {
		return true
	}
	if (/^src\/entities\/[^/]+\/repository\//u.test(path) || /^src\/shared\/.+\.(?:adapter|gateway|persister|repository)\.[jt]s$/u.test(path)) {
		return true
	}
	const role = path.split('.').at(-2)
	return role !== undefined && policy.allowedRoles.has(role)
}

function reportEffectPackage(node, name, report, policy) {
	if (typeof name === 'string' && matchesPackage(name, policy.packages)) {
		report(node, name)
	}
}

function isUnshadowed(context, node) {
	if (!node || node.type !== 'Identifier') {
		return true
	}
	let scope = context.sourceCode.getScope(node)
	while (scope) {
		const variable = scope.set.get(node.name)
		if (variable) {
			return variable.defs.length === 0
		}
		scope = scope.upper
	}
	return true
}

function createEffectPolicy(overrides) {
	const policy = createPolicy(overrides ? { effects: overrides } : {})
	const effects = policy.effects
	const allowedRoles = new Set()
	for (const entry of effects.catalog) {
		for (const role of entry.allowedRoles) {
			allowedRoles.add(role)
		}
	}
	return {
		allowedRoles,
		calls: effects.catalog.filter((entry) => entry.kind === 'global' || entry.kind === 'method'),
		compositionRoot: new Set(policy.compositionRoot.files),
		constructors: new Set(effects.constructors),
		members: effects.catalog.filter((entry) => entry.kind === 'global' || entry.kind === 'method'),
		packages: effects.packages,
	}
}

