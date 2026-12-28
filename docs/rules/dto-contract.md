# `jst/dto-contract`

Requires every transport DTO under a `dto` file role to carry a schema and a mapper to the domain type.

```ts
// valid: schema declared alongside the DTO
// src/entities/order/repository/order.dto.ts
export const orderSchema = schema({ id: schema.string() })

// invalid: DTO without a schema
// src/entities/order/repository/order.dto.ts
export interface OrderDto { id: string }
```

Configure the DTO roles and mapper suffixes under `contracts.dataBoundary` in `jst.config.ts`.
