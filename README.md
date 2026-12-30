# @jst-stack/eslint-plugin-architecture

Policy-driven architecture boundaries for JST and modular TypeScript applications.

## Install

```bash
npm install --save-dev eslint @jst-stack/eslint-plugin-architecture
```

```js
import architecture, { defineArchitecture } from '@jst-stack/eslint-plugin-architecture'

const policy = defineArchitecture({
	styles: { moduleExtension: 'scss' },
})

export default [
	...architecture.createConfig(policy),
]
```

Run project-wide contracts separately:

```bash
npx jst-architecture architecture styles budgets
```

## Supported versions

- Node.js `>=22.18.0`
- ESLint `^9.5.0 || ^10.0.0`

## Exported API

| Export | Shape |
| --- | --- |
| `.` | default plugin with `configs.recommended`, `createConfig(policy)`, `defaultPolicy`, `meta`, `rules`; named `defineArchitecture` |
| `./cli` | the `jst-architecture` binary |
| `./diagnostics` | frozen `diagnosticCodes` list |
| `./schema` | `schema/jst-policy.schema.json` |

## Documentation

- [Architecture rules](https://github.com/jst-stack/jst/blob/main/docs/reference/architecture-rules.md)
- [Configuration reference](https://github.com/jst-stack/jst/blob/main/docs/reference/configuration.md)
- [Example policy](https://github.com/jst-stack/jst/blob/main/docs/reference/example-policy.md)
- [Command surfaces](https://github.com/jst-stack/jst/blob/main/docs/reference/cli-modes.md)
- [Diagnostics index](https://github.com/jst-stack/jst/blob/main/docs/reference/diagnostics.md)
