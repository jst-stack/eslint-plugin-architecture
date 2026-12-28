# `jst/transport-boundary`

Keeps raw transport payloads inside repository adapters and requires them to pass through a mapper before leaving the adapter.

```ts
// valid: payload mapped
export async function load() {
	const payload = await fetch('/orders')
	return map(payload)
}

// invalid: raw payload returned
export async function load() {
	const payload = await fetch('/orders')
	return payload
}
```

Configure mapper names and allowed roles under `contracts.dataBoundary` in `jst.config.ts`.
