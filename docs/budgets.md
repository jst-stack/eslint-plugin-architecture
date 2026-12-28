# Budget limits and decision records

Every entry under `performance.budgets.limits` in `jst.config.ts` is a `BudgetLimit` object:

```ts
interface BudgetLimit {
	value: number
	decision?: string
	decisionOwner?: string
	decisionReason?: string
	decisionReviewDate?: string
}
```

```ts
export default defineConfig({
	performance: {
		budgets: {
			limits: {
				initialJs: {
					value: 200_000,
					decision: 'docs/decisions/0003-raise-initial-js.md',
					decisionOwner: 'frontend-platform',
					decisionReason: 'Adds the offline shell required for field work.',
					decisionReviewDate: '2027-01-31',
				},
				initialCss: { value: 40_000 },
			},
		},
	},
})
```

## Rules

- A limit is **raised** when its `value` exceeds the value recorded in the committed baseline file (`performance.budgets.baselineFile`).
- A raise fails unless a `decision` document exists with owner, reason, and review date lines; the path must live under `docs/decisions/`.
- Lowering a limit never requires a decision.
- The baseline is a measurement reference only. It never permits an overage: a measured value above `value` fails even when the baseline is higher (FR-049).
- Metrics: `initialJs`, `initialCss`, `perRoute`, `largestChunk`, `vendorShare`, `total`.
- `decision`, `decisionOwner`, `decisionReason`, and `decisionReviewDate` may be `null` (or omitted) for limits that have never been raised.

Diagnostics: `budgets.css-gzip`, `budgets.javascript-gzip`, `budgets.unexpected-chunk`, and `performance.budgets.limits.<metric>` decision failures.
