import { readdir } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
import process from 'node:process'
import { defaultPolicy } from '../configs/defaultPolicy.config.mjs'
import { DiagnosticError, diagnostic } from '../diagnostics/diagnostic.model.mjs'

export async function checkDeployArtifact(root = process.cwd(), policy = defaultPolicy) {
	const artifactRoot = resolve(root, 'build/client')
	const maps = await collectMaps(artifactRoot)
	const optIn = process.env[policy.sourceMaps.optInEnv] === '1'
	if (maps.length > 0 && (!policy.sourceMaps.defaultEnabled || !optIn)) {
		throw new DiagnosticError(
			maps.map((file) =>
				diagnostic(
					'artifact.source-map',
					`Deploy artifact contains a source map: ${file}`,
					`Remove the map from the production build. Source maps are opt-in through ${policy.sourceMaps.optInEnv}=1.`,
					file,
				),
			),
		)
	}
	return Object.freeze({ maps })
}

async function collectMaps(directory, prefix = '') {
	let entries
	try {
		entries = await readdir(directory, { withFileTypes: true })
	}
	catch (error) {
		if (error.code === 'ENOENT') {
			return []
		}
		throw error
	}
	const maps = []
	for (const entry of entries) {
		const relative = prefix ? `${prefix}/${entry.name}` : entry.name
		if (entry.isDirectory()) {
			maps.push(...(await collectMaps(resolve(directory, entry.name), relative)))
			continue
		}
		if (extname(entry.name) === '.map') {
			maps.push(relative)
		}
	}
	return maps
}

