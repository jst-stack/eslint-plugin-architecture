import { createPolicy } from '../configs/defaultPolicy.config.mjs'
import { getProjectPath } from '../lib/path.lib.mjs'

export const dtoContract = {
	meta: {
		docs: {
			description: 'Require a schema for every transport shape and a mapper in the slice model layer.',
			recommended: true,
			url: 'https://github.com/jst-stack/eslint-plugin-architecture/blob/main/docs/rules/dto-contract.md',
		},
		messages: {
			discarded: 'The schema result is discarded. Bind the parsed value and return the mapper result derived from it.',
			mapperLocation: 'Place mapper "{{name}}" in the slice model directory; mappers are domain code, not transport code.',
			mapperMissing: 'Transport shape "{{name}}" has no mapper. Add <name>.mapper.ts to the slice model directory.',
			schemaMissing: 'Export a schema from "{{name}}" so the transport shape is validated at runtime.',
		},
		schema: [{ type: 'object' }],
		type: 'problem',
	},
	create(context) {
		const policy = createDtoPolicy(context.options[0])
		const path = getProjectPath(context.filename)
		const isDto = /\.dto\.[jt]sx?$/u.test(path)
		const isMapper = /\.mapper\.[jt]sx?$/u.test(path)
		if (!isDto && !isMapper) {
			return {
				ExpressionStatement(node) {
					if (isSchemaCall(node.expression, policy)) {
						context.report({ messageId: 'discarded', node })
					}
				},
			}
		}
		if (isMapper) {
			return {
				Program(node) {
					if (!/^src\/(?:entities|features|modules|widgets)\/[^/]+\/model\//u.test(path)) {
						context.report({ data: { name: path.split('/').at(-1) }, messageId: 'mapperLocation', node })
					}
				},
			}
		}
		return {
			Program(node) {
				if (!hasExportedSchema(node)) {
					context.report({ data: { name: path.split('/').at(-1) }, messageId: 'schemaMissing', node })
				}
			},
			ExpressionStatement(node) {
				if (isSchemaCall(node.expression, policy)) {
					context.report({ messageId: 'discarded', node })
				}
			},
		}
	},
}

function hasExportedSchema(node) {
	return node.body.some((statement) => {
		if (statement.type !== 'ExportNamedDeclaration') {
			return false
		}
		const declaration = statement.declaration
		if (!declaration) {
			return false
		}
		if (declaration.type === 'VariableDeclaration') {
			return declaration.declarations.some((item) => item.id.type === 'Identifier' && /schema$/iu.test(item.id.name))
		}
		if (declaration.type === 'TSInterfaceDeclaration' || declaration.type === 'TSTypeAliasDeclaration') {
			return false
		}
		return false
	})
}

function isSchemaCall(node, policy) {
	if (node.type !== 'CallExpression' || node.callee.type !== 'MemberExpression') {
		return false
	}
	const property = node.callee.property
	if (property.type !== 'Identifier' || !['parse', 'safeParse'].includes(property.name)) {
		return false
	}
	const object = node.callee.object
	return object.type === 'Identifier' && policy.schemaNames.has(object.name)
}

function createDtoPolicy(overrides) {
	createPolicy(overrides ? { contracts: overrides } : {})
	return { schemaNames: new Set(['schema', 'Schema']) }
}

