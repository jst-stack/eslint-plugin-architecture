# `jst/effect-lifecycle`

Requires every effect paired with a release call (object URLs, subscriptions, timers, listeners) to be released on every exit path.

```ts
// valid: released in finally
export function open() {
	const url = URL.createObjectURL(new Blob())
	try {
		return url
	} finally {
		URL.revokeObjectURL(url)
	}
}

// invalid: never released
export function open() {
	return URL.createObjectURL(new Blob())
}
```

Paired constructors and releases are declared in `src/lib/effectCatalog.lib.mjs` and may be overridden through `effects` in `jst.config.ts`.
