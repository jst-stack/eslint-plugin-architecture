# `jst/file-contract`

Enforces `<lowerCamelName>.<role>.<extension>`, configured role directories, slice names, and test suffixes.

```text
valid:   src/entities/order/model/order.model.ts
valid:   src/entities/order/__tests__/order.model.test.ts
invalid: src/entities/order/ui/Order.tsx
invalid: src/entities/order/ui/order.service.ts
```

Configure roles, directories, framework files, and test suffixes under `files` in `jst.config.ts`.

`invalidate` is a registered role (directory `model`), so entity invalidation contracts named `<name>.invalidate.ts` pass without an exception; see [entity-invalidation.md](./entity-invalidation.md).
