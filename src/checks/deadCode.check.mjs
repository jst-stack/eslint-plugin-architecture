import { readdir, readFile } from 'node:fs/promises'
import { relative, resolve, sep } from 'node:path'
import { DiagnosticError, diagnostic } from '../diagnostics/diagnostic.model.mjs'

const SOURCE_EXTENSIONS = /\.(?:ts|tsx|js|jsx|mjs)$/u
const IMPORT_PATTERN = /from\s+'(?<source>\.[^']+)'/gu
const IMPORTED_NAMES = /import\s+(?:type\s+)?(?:\{(?<named>[^}]*)\}|(?<default>\w+))/gu
const EXPORT_PATTERN = /export\s+(?:async\s+)?(?:function|const|class|interface|type)\s+(?<name>\w+)/gu
const TYPE_PATTERN = /export\s+(?:interface|type)\s+(?<name>\w+)/gu
const STANDALONE_PATTERN = /jst-standalone/u

export async function checkDeadCode(root) {
	const files = await listFiles(root)
	const graph = await buildGraph(root, files)
	const failures = collectFailures(graph)
	if (failures.length) {
		throw new DiagnosticError(failures)
	}
	return Object.freeze({ files: files.length })
}

async function listFiles(directory) {
	const entries = await readdir(directory, { withFileTypes: true }).catch(() => [])
	const files = []
	for (const entry of entries) {
		const path = resolve(directory, entry.name)
		if (entry.isDirectory()) {
			files.push(...await listFiles(path))
		}
		else if (SOURCE_EXTENSIONS.test(entry.name)) {
			files.push(path)
		}
	}
	return files
}

async function buildGraph(root, files) {
	const graph = new Map()
	for (const file of files) {
		const text = await readFile(file, 'utf8')
		graph.set(relative(root, file).split(sep).join('/'), {
			imported: [...text.matchAll(IMPORT_PATTERN)].map(match => match.groups.source),
			exports: [...text.matchAll(EXPORT_PATTERN)].map(match => match.groups.name),
			standalone: STANDALONE_PATTERN.test(text),
			text,
			types: [...text.matchAll(TYPE_PATTERN)].map(match => match.groups.name),
		})
	}
	return graph
}

function collectFailures(graph) {
	const importedSpecifiers = new Set()
	const importedNames = new Set()
	for (const entry of graph.values()) {
		for (const specifier of entry.imported) {
			importedSpecifiers.add(specifier)
		}
		for (const name of namesImported(entry.text)) {
			importedNames.add(name)
		}
	}
	const failures = []
	for (const [path, entry] of graph) {
		if (isEntry(path)) {
			continue
		}
		if (!isReferenced(path, importedSpecifiers)) {
			failures.push(deadCode(path, 'dead-code.unused-file', `${path} is never imported.`))
			continue
		}
		if (isSliceFile(path) && entry.standalone) {
			continue
		}
		failures.push(...unusedExports(path, entry, importedNames))
	}
	return failures
}

function namesImported(text) {
	const names = []
	for (const match of text.matchAll(IMPORTED_NAMES)) {
		const named = match.groups.named ?? ''
		for (const part of named.split(',')) {
			const trimmed = part.trim().replace(/^type\s+/u, '').split(/\s+as\s+/u)[0]
			if (trimmed) {
				names.push(trimmed)
			}
		}
		if (match.groups.default) {
			names.push(match.groups.default)
		}
	}
	return names
}

function isEntry(path) {
	return /\/index\.(?:ts|tsx)$/u.test(path) || /\.(?:entry|public|test|spec)\./u.test(path) || path.includes('/tests/')
}

function isSliceFile(path) {
	return /^src\/(?:entities|features|modules|widgets)\//u.test(path)
}

function isReferenced(path, importedSpecifiers) {
	const stem = path.replace(SOURCE_EXTENSIONS, '').replace(/\/index$/u, '')
	const base = stem.split('/').at(-1)
	for (const specifier of importedSpecifiers) {
		if (specifier.endsWith(`/${base}`) || specifier.endsWith(`/${base}.ts`) || specifier.endsWith(`/${base}.tsx`)) {
			return true
		}
	}
	return false
}

function unusedExports(path, entry, importedNames) {
	const failures = []
	for (const name of entry.exports) {
		if (entry.types.includes(name)) {
			if (!importedNames.has(name)) {
				failures.push(deadCode(path, 'dead-code.unused-type', `Exported type "${name}" in ${path} is never imported.`))
			}
			continue
		}
		if (!importedNames.has(name) && occurrences(entry.text, name) < 2) {
			failures.push(deadCode(path, 'dead-code.unused-export', `Exported symbol "${name}" in ${path} is never imported.`))
		}
	}
	return failures
}

function occurrences(text, name) {
	return text.split(new RegExp(`\\b${name}\\b`, 'gu')).length - 1
}

function deadCode(file, code, message) {
	return diagnostic(code, message, 'Remove the dead code or wire it into a consumer.', file)
}