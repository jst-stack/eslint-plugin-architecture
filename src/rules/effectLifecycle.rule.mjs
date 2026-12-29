import { createPolicy } from '../configs/defaultPolicy.config.mjs'
import { childValues } from '../lib/sourceAst.lib.mjs'

export const effectLifecycle = {
	meta: {
		docs: {
			description: 'Require every acquired browser resource to be released on every exit path.',
			recommended: true,
			url: 'https://github.com/jst-stack/eslint-plugin-architecture/blob/main/docs/rules/effect-lifecycle.md',
		},
		messages: {
			unreleased: 'Resource acquired by {{acquisition}} is never released. Release it with {{release}} in a finally block, teardown or cleanup.',
			conditional: 'Resource acquired by {{acquisition}} is released only conditionally. Release it on every exit path with {{release}}.',
			unrelated: '{{release}} is called in an unrelated callback. Release it in the function that acquired the resource or in its returned teardown.',
		},
		schema: [{ type: 'object' }],
		type: 'problem',
	},
	create(context) {
		const pairs = lifecyclePairs(context.options[0])
		return {
			Program(node) {
				for (const fn of collectFunctions(node)) {
					validateFunction(context, fn, pairs)
				}
			},
		}
	},
}

function validateFunction(context, fn, pairs) {
	if (!fn.body) {
		return
	}
	for (const pair of pairs) {
		validatePair(context, fn, pair)
	}
}

function validatePair(context, fn, pair) {
	const acquisitions = collectCalls(fn.body, pair.acquisition)
	if (acquisitions.length === 0) {
		return
	}
	const scope = { context, fn, pair, releases: collectCalls(fn.body, pair.release) }
	for (const acquisition of acquisitions) {
		reportMissingRelease(scope, acquisition)
		reportMisplacedRelease(scope, acquisition)
	}
}

function reportMissingRelease(scope, acquisition) {
	const { context, fn, pair, releases } = scope
	if (releases.length > 0 || isReleasedByCaller(fn, pair)) {
		return
	}
	context.report({ data: { acquisition: pair.acquisition, release: pair.release }, messageId: 'unreleased', node: acquisition })
}

function reportMisplacedRelease(scope, acquisition) {
	const { context, fn, pair, releases } = scope
	if (releases.length === 0) {
		return
	}
	if (releases.every(release => !sharesScope(release, acquisition, fn.body))) {
		context.report({ data: { release: pair.release }, messageId: 'unrelated', node: releases[0] })
		return
	}
	const guarded = releases.every(release => isInFinally(release, fn.body) || isReturnedTeardown(fn, release) || isEffectCleanup(fn))
	if (!guarded) {
		context.report({ data: { acquisition: pair.acquisition, release: pair.release }, messageId: 'conditional', node: releases[0] })
	}
}

function isReleasedByCaller(fn, pair) {
	if (!pair.allowReturn) {
		return false
	}
	const parent = fn.parent
	if (!parent || parent.type !== 'ReturnStatement') {
		return false
	}
	const caller = enclosingFunction(parent)
	if (!caller) {
		return false
	}
	return collectCalls(caller.body, pair.release).length > 0
}

function isReturnedTeardown(fn, release) {
	if (fn.type === 'ArrowFunctionExpression' && fn.body.type !== 'BlockStatement') {
		return false
	}
	const returned = fn.body.body.filter((statement) => statement.type === 'ReturnStatement')
	return returned.some((statement) => statement.argument && containsNode(statement.argument, release))
}

function isEffectCleanup(fn) {
	const parent = fn.parent
	return parent?.type === 'CallExpression' && parent.callee.type === 'MemberExpression' && parent.callee.property.name === 'useEffect'
}

function isInFinally(release, body) {
	return containsInFinally(body, release)
}

function containsInFinally(node, target) {
	if (!node || typeof node !== 'object') {
		return false
	}
	if (node.type === 'TryStatement' && node.finalizer && containsNode(node.finalizer, target)) {
		return true
	}
	return childValues(node).some(value => descend(value, target))
}

function descend(value, target) {
	if (Array.isArray(value)) {
		return value.some(item => containsInFinally(item, target))
	}
	return Boolean(value && typeof value === 'object' && value.type) && containsInFinally(value, target)
}

function sharesScope(release, acquisition, body) {
	const releasePath = pathToRoot(body, release)
	const acquisitionPath = pathToRoot(body, acquisition)
	if (!releasePath || !acquisitionPath) {
		return true
	}
	let shared = body
	for (const [index, node] of releasePath.entries()) {
		if (acquisitionPath[index] === node) {
			shared = node
			continue
		}
		break
	}
	if (shared === body) {
		return true
	}
	return !isConditional(shared)
}

function isConditional(node) {
	return ['IfStatement', 'ConditionalExpression', 'SwitchStatement'].includes(node.type)
}

function pathToRoot(root, target) {
	const path = []
	const visit = (node) => {
		if (!node || typeof node !== 'object') {
			return false
		}
		if (node === target) {
			path.push(node)
			return true
		}
		for (const value of childValues(node)) {
			if (descendTo(value, visit)) {
				path.unshift(node)
				return true
			}
		}
		return false
	}
	return visit(root) ? path : undefined
}

function descendTo(value, visit) {
	const items = Array.isArray(value) ? value : [value]
	return items.some(item => item && typeof item === 'object' && item.type && visit(item))
}

function containsNode(root, target) {
	if (root === target) {
		return true
	}
	if (!root || typeof root !== 'object') {
		return false
	}
	return childValues(root).some(value => descendNode(value, target))
}

function descendNode(value, target) {
	if (Array.isArray(value)) {
		return value.some(item => containsNode(item, target))
	}
	return Boolean(value && typeof value === 'object' && value.type) && containsNode(value, target)
}

function collectFunctions(node) {
	const functions = []
	const visit = (value) => {
		if (!value || typeof value !== 'object') {
			return
		}
		if (value.type === 'FunctionDeclaration' || value.type === 'FunctionExpression' || value.type === 'ArrowFunctionExpression') {
			functions.push(value)
		}
		for (const child of childValues(value)) {
			if (Array.isArray(child)) {
				child.forEach(visit)
			}
			else if (child && typeof child === 'object' && child.type) {
				visit(child)
			}
		}
	}
	visit(node)
	return functions
}

function enclosingFunction(node) {
	let current = node.parent
	while (current) {
		if (current.type === 'FunctionDeclaration' || current.type === 'FunctionExpression' || current.type === 'ArrowFunctionExpression') {
			return current
		}
		current = current.parent
	}
	return undefined
}

function collectCalls(root, name) {
	const calls = []
	const visit = (value) => {
		if (!value || typeof value !== 'object') {
			return
		}
		if (value.type === 'CallExpression' && callName(value) === name) {
			calls.push(value)
		}
		for (const child of childValues(value)) {
			if (Array.isArray(child)) {
				child.forEach(visit)
			}
			else if (child && typeof child === 'object' && child.type) {
				visit(child)
			}
		}
	}
	visit(root)
	return calls
}

function callName(node) {
	const callee = node.callee
	if (callee.type === 'Identifier') {
		return callee.name
	}
	if (callee.type === 'MemberExpression' && callee.property.type === 'Identifier') {
		return callee.property.name
	}
	return undefined
}

function lifecyclePairs(overrides) {
	const policy = createPolicy(overrides ? { effects: overrides } : {})
	const pairs = []
	for (const entry of policy.effects.catalog) {
		if (entry.acquisition && entry.release) {
			pairs.push({ acquisition: entry.acquisition, allowReturn: true, release: entry.release })
		}
	}
	return pairs
}

