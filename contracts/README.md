# API Contracts

OpenAPI schema is generated directly from FastAPI (`/api/v1/openapi.json`).

To regenerate TypeScript types for `apps/web`:
```bash
npx openapi-typescript http://localhost:8000/api/v1/openapi.json -o contracts/api-types.d.ts
```
