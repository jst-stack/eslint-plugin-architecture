<!-- docs:generated:package-rule-projection -->
# architecture/transport-boundary

Keep transport shapes at the repository boundary and return the mapper result.

- Identifier: architecture/transport-boundary
- Prohibition: A transport shape reaching UI or service code, a repository returning the raw payload, or a payload entering without schema validation.
- Repair command: npm run lint:architecture
- Canonical entry: https://github.com/jst-stack/jst/blob/main/docs/reference/architecture-rules.md#architecturetransport-boundary
- Owning package: @jst-stack/eslint-plugin-architecture

This page is generated from js-template/docs/reference/rules.catalog.json. Edit the catalog and run npm run docs:generate in the template repository.
