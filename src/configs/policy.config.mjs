import { deriveEffectSets, effectCatalog } from '../lib/effectCatalog.lib.mjs'

const derivedEffects = deriveEffectSets(effectCatalog)
const limit = value => ({ decision: null, decisionOwner: null, decisionReason: null, decisionReviewDate: null, value })

const defaults = {
	architecture: {
		containerFiles: ['src/app/container/container.composition.ts', 'src/app/container/container.ts'],
		decisionDirectory: 'docs/decisions',
		packageRoots: ['packages'],
		providerGlobs: [
			'../../entities/**/*.provider.ts',
			'../../features/**/*.provider.ts',
			'../../modules/**/*.provider.ts',
			'../../shared/**/*.provider.ts',
		],
		requiredDecisionHeadings: ['Context', 'Decision', 'Consequences', 'Revisit when', 'Rollback'],
		requiredDependencies: ['@needle-di/core'],
		serviceLocatorOwners: ['app', 'pages'],
	},
	compositionRoot: {
		files: [
			'src/app/container/container.composition.ts',
			'src/app/container/container.ts',
			'src/entry.client.tsx',
			'src/entry.server.tsx',
			'src/root.tsx',
		],
	},
	contracts: {
		accessibility: { enabled: true, scope: 'modal-dialog' },
		dataBoundary: { enabled: true, mapperSuffix: '.mapper', schemaImport: 'zod' },
		featureEntry: { enabled: true, forbiddenModules: ['@/shared/api', '@/shared/cache'] },
		suppressions: { enabled: true, file: 'jst-exceptions.json' },
		ssr: { enabled: false },
	},
	e2e: {
		decision: null,
		maxSkipRatio: 0.1,
		minExecutedSmoke: 5,
		profiles: {
			authenticated: { enabled: false },
			integration: { enabled: false },
			live: { enabled: false },
			smoke: { enabled: true },
		},
	},
	effects: {
		catalog: effectCatalog,
		constructors: derivedEffects.constructors,
		globals: derivedEffects.globals,
		packages: ['@apollo/client', '@firebase/', '@supabase/', 'axios', 'firebase', 'graphql-request', 'ky', 'urql', 'wretch'],
	},
	exceptions: [],
	files: {
		entrySuffixes: ['.entry.ts', '.entry.tsx'],
		frameworkFiles: ['src/entry.client.tsx', 'src/entry.server.tsx', 'src/root.tsx', 'src/routes.ts', 'src/vite-env.d.ts'],
		roleDirectories: {
			action: 'model',
			adapter: 'repository',
			builder: 'model',
			component: 'ui',
			dto: 'repository',
			entry: null,
			gateway: 'repository',
			injector: null,
			invalidate: 'model',
			mapper: 'model',
			model: 'model',
			handler: 'repository',
			parser: 'repository',
			persister: 'repository',
			provider: null,
			public: null,
			repository: 'repository',
			schema: 'model',
			service: 'services',
			store: null,
			viewModel: null,
		},
		roles: [
			'action',
			'adapter',
			'builder',
			'check',
			'component',
			'composition',
			'config',
			'context',
			'dto',
			'entry',
			'factory',
			'gateway',
			'handler',
			'hook',
			'injector',
			'invalidate',
			'lib',
			'mapper',
			'model',
			'page',
			'parser',
			'persister',
			'policy',
			'provider',
			'public',
			'repository',
			'rule',
			'schema',
			'service',
			'store',
			'types',
			'util',
			'viewModel',
		],
		sliceDirectories: {
			entities: ['__tests__', 'lib', 'model', 'repository', 'services', 'ui'],
			features: ['__tests__', 'lib', 'model', 'ui'],
			modules: ['__tests__', 'lib', 'model', 'pages', 'repository', 'services', 'ui'],
			widgets: ['__tests__', 'lib', 'model', 'ui'],
		},
		testSuffixes: ['test'],
	},
	generator: {
		layers: { entity: 'entities', feature: 'features', module: 'modules', widget: 'widgets' },
		testDirectory: '__tests__',
	},
	imports: {
		alias: '@/',
		layers: {
			app: ['app', 'pages', 'modules', 'widgets', 'features', 'entities', 'shared'],
			pages: ['pages', 'modules', 'widgets', 'features', 'entities', 'shared'],
			modules: ['modules', 'widgets', 'features', 'entities', 'shared'],
			widgets: ['widgets', 'features', 'entities', 'shared'],
			features: ['features', 'entities', 'shared'],
			entities: ['entities', 'shared'],
			shared: ['shared'],
		},
		slicedLayers: ['pages', 'modules', 'widgets', 'features', 'entities'],
		publicApiSuffix: '.public',
		statePackages: ['@reatom/', '@reduxjs/', '@tanstack/react-query', 'effector', 'jotai', 'mobx', 'redux', 'zustand'],
	},
	limits: { maxPublicApiExports: 30 },
	performance: {
		budgets: {
			baselineFile: '.jst/budgets.baseline.json',
			gzipCssBytes: 50_000,
			gzipJavaScriptBytes: 250_000,
			limits: {
				initialCss: limit(50_000),
				initialJs: limit(250_000),
				largestChunk: limit(150_000),
				perRoute: limit(120_000),
				total: limit(420_000),
				vendorShare: limit(0.5),
			},
			unexpectedChunks: [],
		},
	},
	sourceMaps: { defaultEnabled: false, optInEnv: 'JST_SOURCEMAP' },
	styles: { globalFiles: ['index.css'], moduleExtension: 'css' },
	ui: {
		forbiddenImportPatterns: ['{alias}app/**', '**/*.injector', '**/*.store', '**/data/**', '**/repository/**', '**/services/**'],
		statePackages: ['@apollo/client', '@reduxjs/', '@reatom/', '@tanstack/react-query', 'effector', 'jotai', 'mobx', 'redux', 'zustand'],
	},
}

import { assertPlainObject, deepFreeze, merge, validateOverrides, validatePolicy } from '../lib/policyValidation.lib.mjs'

export function normalizePolicy(overrides) {
	assertPlainObject(overrides, 'policy')
	validateOverrides(overrides, defaults)
	const policy = merge(defaults, overrides)
	validatePolicy(policy)
	return deepFreeze(policy)
}

