---
name: OpenAPI integer schemas
description: Work around the generated Zod integer schema incompatibility in this workspace.
---

Use `type: number` with `multipleOf: 1` for integer-valued OpenAPI fields, and keep integer checks in server validation.

**Why:** The workspace's Orval-to-Zod generation emitted `zod.int()`, which is unavailable in its installed Zod package and breaks library typechecking.

**How to apply:** When adding integer inputs or limits to `lib/api-spec/openapi.yaml`, prefer `number` plus `multipleOf: 1`, run codegen, and verify the generated Zod schema before checking the app packages.
