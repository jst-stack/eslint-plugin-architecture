import { createPolicy } from '../configs/defaultPolicy.config.mjs'
import { getProjectPath } from '../lib/path.lib.mjs'

const rawPayloadCall = new Set(['json', 'text', 'arrayBuffer', 'blob', 'formData'])

export const transportBoundary = {
	meta: {
		docs: {
			description: 'Keep transport shapes at the repository boundary and return the mapper result.',
			recommended: true,
			url: 'https://github.com/jst-stack/eslint-plugin-architecture/blob/main/docs/rules/transport-boundary.md',
		},
		messages: {
			dtoInUi: 'A UI file cannot reference transport shape "{{name}}"; map it in the repository and consume the domain model.',
			dtoInService: 'A service contract cannot reference transport shape "{{name}}"; map it in the repository and depend on the domain model.',
			missingMapper: 'Repository "{{name}}" returns the raw payload. Return the value produced by the mapper instead.',
			unvalidatedPayload: 'Transport data enters "{{name}}" without runtime validation; parse it with the declared schema before mapping.',
		},
		schema: [{ type: 'object' }],
		type: 'problem',
	},
	create(context) {
		const policy = createBoundaryPolicy(context.options[0])
		const path = getProjectPath(context.filename)
		const role = fileRole(path)
		if (role === 'ui') {
			return {
				ImportDeclaration(node) {
					reportTransportImport(context, node, 'dtoInUi')
				},
				ImportExpression(node) {
					reportTransportImport(context, node, 'dtoInUi')
				},
			}
		}
		if (role === 'service') {
			return {
				ImportDeclaration(node) {
					reportTransportImport(context, node, 'dtoInService')
				},
				ImportExpression(node) {
					reportTransportImport(context, node, 'dtoInService')
				},
			}
		}
		if (role !== 'repository') {
			return {}
		}
		return {
			ReturnStatement(node) {
				validateReturn(context, node, policy)
			},
		}
	},
}

function fileRole(path) {
	if (!path.startsWith('src/')) {
		return undefined
	}
	if (/\.(?:component|hook|page|view)\.[jt]sx?$/u.test(path) || path.includes('/ui/')) {
		return 'ui'
	}
	if (/\.service\.[jt]s$/u.test(path)) {
		return 'service'
	}
	if (/\.(?:gateway|persister|repository)\.[jt]s$/u.test(path)) {
		return 'repository'
	}
	return undefined
}

function reportTransportImport(context, node, messageId) {
	const name = importName(node.source?.value)
	if (name) {
		context.report({ data: { name }, messageId, node })
	}
}

function importName(specifier) {
	if (typeof specifier !== 'string' || !specifier.endsWith('.dto')) {
		return undefined
	}
	return specifier.split('/').at(-1)
}

function validateReturn(context, node, policy) {
	if (!node.argument) {
		return
	}
	const payloads = collectRawPayloads(context, node, policy)
	if (payloads.size === 0) {
		return
	}
	const returned = identifiersIn(node.argument)
	const offender = returned.find((name) => payloads.has(name))
	if (offender) {
		context.report({ data: { name: offender }, messageId: 'missingMapper', node })
	}
}

function collectRawPayloads(context, node, policy) {
	const payloads = new Set()
	const validated = new Set()
	const scope = context.sourceCode.getScope(node)
	for (const variable of scope.variables) {
		for (const definition of variable.defs) {
			classifyDefinition({ definition, payloads, policy, validated, variable })
		}
	}
	for (const name of validated) {
		payloads.delete(name)
	}
	return payloads
}

function classifyDefinition({ definition, payloads, policy, validated, variable }) {
	if (definition.type !== 'Variable' || !definition.node.init) {
		return
	}
	const init = definition.node.init
	if (isSchemaCall(init, policy)) {
		validated.add(variable.name)
		return
	}
	if (isRawCall(init, policy)) {
		payloads.add(variable.name)
		return
	}
	if (isMapperCall(init, policy)) {
		return
	}
	if (init.type === 'Identifier' && (payloads.has(init.name) || validated.has(init.name))) {
		payloads.add(variable.name)
		validated.add(variable.name)
	}
}

function isSchemaCall(node, policy) {
	if (node.type !== 'AwaitExpression' && node.type !== 'CallExpression') {
		return false
	}
	const call = unwrapAwait(node)
	return (
		call?.type === 'CallExpression' &&
		call.callee.type === 'MemberExpression' &&
		call.callee.property.type === 'Identifier' &&
		['parse', 'safeParse'].includes(call.callee.property.name) &&
		call.callee.object.type === 'Identifier' &&
		policy.schemaNames.has(call.callee.object.name)
	)
}

function isRawCall(node, policy) {
	const call = unwrapAwait(node)
	if (!call || call.type !== 'CallExpression') {
		return false
	}
	if (
		call.callee.type === 'MemberExpression' &&
		call.callee.property.type === 'Identifier' &&
		rawPayloadCall.has(call.callee.property.name)
	) {
		return true
	}
	if (call.callee.type === 'Identifier' && call.callee.name === 'fetch') {
		return true
	}
	return call.arguments.some((argument) => isRawCall(argument, policy))
}

function isMapperCall(node, policy) {
	const call = unwrapAwait(node)
	if (!call || call.type !== 'CallExpression' || call.callee.type !== 'Identifier') {
		return false
	}
	return policy.mapperNames.has(call.callee.name)
}

function unwrapAwait(node) {
	if (node.type === 'AwaitExpression') {
		return node.argument
	}
	if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression' && node.callee.property.name === 'then') {
		return unwrapAwait(node.callee.object)
	}
	return node
}

function identifiersIn(node) {
	if (!node) {
		return []
	}
	if (node.type === 'Identifier') {
		return [node.name]
	}
	if (node.type === 'ObjectExpression') {
		return node.properties.flatMap((property) => (property.type === 'Property' ? identifiersIn(property.value) : []))
	}
	if (node.type === 'AwaitExpression') {
		return identifiersIn(node.argument)
	}
	if (node.type === 'TSAsExpression' || node.type === 'TSNonNullExpression') {
		return identifiersIn(node.expression)
	}
	return []
}

function createBoundaryPolicy(overrides) {
	const policy = createPolicy(overrides ? { contracts: overrides } : {})
	return {
		mapperNames: new Set(['map', 'toDomain'].concat(policy.contracts.dataBoundary.mapperSuffix.replace('.', ''))),
		schemaNames: new Set(['schema', 'Schema']),
	}
}

