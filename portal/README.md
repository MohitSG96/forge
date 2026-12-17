# portal/

Backstage app (new backend system). Not generated yet: Week 2.

Create it here with:

```bash
cd portal && npx @backstage/create-app@latest --path . --skip-install
```

Expected layout afterwards:

- `packages/app/`: frontend (React)
- `packages/backend/`: backend + Keycloak OIDC auth
- `plugins/scaffolder-forge-actions/`: `forge:keycloak:create-client`,
  `forge:grafana:create-dashboard`, `forge:gitops:add-app`

Owner: `backstage-developer` agent. Action workflow: `/new-scaffolder-action`.
