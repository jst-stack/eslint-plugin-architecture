# Entity invalidation contract

An entity owns its cache keys. When a feature needs to refresh server state it calls an invalidation contract published by the owning entity instead of importing the cache client directly.

```ts
// src/entities/cart/model/cart.invalidate.ts
export interface CartInvalidation {
	invalidate: () => Promise<void>
}

export async function invalidateCart(): Promise<void> {
	await Promise.resolve()
}
```

```ts
// src/entities/cart/cart.public.ts
export { invalidateCart } from './model/cart.invalidate'
```

```ts
// valid: a feature entry calls the published contract
// src/features/checkout/checkout.entry.ts
import { invalidateCart } from '@/entities/cart/cart.public'
```

`invalidate` is a first-class role in the `files.roles` registry with `files.roleDirectories.invalidate = 'model'`, so `*.invalidate.ts` satisfies `jst/file-contract` without an exception. The generator (`create:slice entity`) creates the file and re-exports it from the entity public API.
