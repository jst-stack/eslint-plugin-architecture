const BOUNDARY_ROLES = Object.freeze(['adapter', 'composition', 'gateway', 'persister', 'repository'])
const CONSTRUCTORS = Object.freeze(['BroadcastChannel', 'Blob', 'EventSource', 'FileReader', 'MutationObserver', 'ResizeObserver', 'WebSocket', 'Worker'])
const GLOBALS = Object.freeze([
	'caches',
	'document',
	'document.cookie',
	'fetch',
	'firebase',
	'indexedDB',
	'localStorage',
	'matchMedia',
	'navigator.sendBeacon',
	'sessionStorage',
	'supabase',
	'window',
])
const PAIRED = Object.freeze([
	{ acquisition: 'addEventListener', kind: 'method', name: 'addEventListener', object: 'target', release: 'removeEventListener' },
	{ acquisition: 'createObjectURL', kind: 'method', name: 'URL.createObjectURL', object: 'URL', release: 'revokeObjectURL' },
	{ acquisition: 'requestAnimationFrame', kind: 'global', name: 'requestAnimationFrame', release: 'cancelAnimationFrame' },
	{ acquisition: 'setInterval', kind: 'global', name: 'setInterval', release: 'clearInterval' },
	{ acquisition: 'setTimeout', kind: 'global', name: 'setTimeout', release: 'clearTimeout' },
])

function entry(name, kind, extra = {}) {
	return Object.freeze({ allowedRoles: BOUNDARY_ROLES, kind, name, ...extra })
}

export const effectCatalog = Object.freeze([
	...PAIRED.map(item => entry(item.name, item.kind, { acquisition: item.acquisition, object: item.object, release: item.release })),
	...CONSTRUCTORS.map(name => entry(name, 'constructor')),
	...GLOBALS.map(name => entry(name, 'global')),
])

export function deriveEffectSets(catalog) {
	const constructors = new Set(catalog.filter((item) => item.kind === 'constructor').map((item) => item.name))
	const globals = new Set()
	for (const item of catalog) {
		if (item.kind === 'global') {
			globals.add(item.name.includes('.') ? item.name.split('.')[0] : item.name)
		}
		if (item.kind === 'method' && item.object && item.object !== 'target') {
			globals.add(item.object)
		}
	}
	return { constructors: [...constructors].sort(), globals: [...globals].sort() }
}

export function validateCatalog(catalog) {
	if (!Array.isArray(catalog) || !catalog.length) {
		throw new TypeError('effects.catalog must be a non-empty array of entries.')
	}
	const names = new Set()
	for (const [index, item] of catalog.entries()) {
		validateEntry(item, index, names)
	}
	return catalog
}

function validateEntry(item, index, names) {
	const path = `effects.catalog.${index}`
	if (!item || typeof item !== 'object' || Array.isArray(item)) {
		throw new TypeError(`${path} must be an object.`)
	}
	if (typeof item.name !== 'string' || !item.name.trim()) {
		throw new TypeError(`${path}.name is required.`)
	}
	if (names.has(item.name)) {
		throw new TypeError(`effects.catalog has a duplicate entry: ${item.name}`)
	}
	names.add(item.name)
	if (!['constructor', 'global', 'method'].includes(item.kind)) {
		throw new TypeError(`${path}.kind must be constructor, global, or method.`)
	}
	validateMethod(item, path)
	validateLifecycle(item, path)
	if (!Array.isArray(item.allowedRoles) || !item.allowedRoles.length) {
		throw new TypeError(`${path}.allowedRoles must be a non-empty array.`)
	}
}

function validateMethod(item, path) {
	if (item.kind === 'method' && (typeof item.object !== 'string' || !item.object.trim())) {
		throw new TypeError(`${path}.object is required for a method entry.`)
	}
}

function validateLifecycle(item, path) {
	if (item.acquisition !== undefined && item.release === undefined) {
		throw new TypeError(`${path} acquires a resource but declares no release.`)
	}
}
