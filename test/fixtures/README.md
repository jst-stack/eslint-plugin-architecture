# Fixture corpus

Each directory is one fixture family. A family holds an `expected.json`
declaring the outcome the corpus must observe.

## expected.json

```json
[{ "rule": "import-contract", "outcome": "error", "filename": "src/pages/home/home.page.ts", "input": "import '@/app/value.lib'" }]
```

- `rule`: the architecture rule name without the `jst/` prefix.
- `outcome`: `error`, `warning`, or `allowed`.
- `input`: inline source text; `filename` is the project path used for linting.
- `file`: source file in the family directory instead of `input`; `filename`
  defaults to the `file` value when it contains a slash, otherwise
  `src/shared/lib/<file>`.
- An array of entries declares several cases in one family.

The corpus fails when a rule has no fixture and reports the number of fixtures
per rule.

