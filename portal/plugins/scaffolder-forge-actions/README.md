# @internal/plugin-scaffolder-backend-module-forge-actions

Scaffolder backend module with Forge's custom actions (new backend system):

| Action                           | Does                                                                                                                                                                                                  | Config                                  |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `forge:keycloak:create-client`   | Public OIDC client (PKCE S256) for the service, redirect URIs `<origin><path>` for `redirectPaths` (default `/docs/*`), client roles `<name>:read` / `<name>:write` mapped to the owning team's group | `forge.keycloak.*`                      |
| `forge:grafana:create-dashboard` | RED dashboard from `observability/dashboards/red-service.json` in folder `Services`                                                                                                                   | `forge.grafana.*`                       |
| `forge:gitops:add-app`           | `<env>/<name>/{config,values}.yaml` in the GitOps repo, PR from `add-<name>-<env>`                                                                                                                    | `forge.gitops.*`, `integrations.github` |

All three are idempotent and support dry-run. Inputs, outputs and examples are listed at
`/create/actions` in the portal. The config schema is in `config.d.ts`; every key is
optional so the portal starts without it, and an action fails with a clear error when it
runs without the keys it needs.

`src/assets/red-service.json` is a copy of `observability/dashboards/red-service.json` (the
backend bundle must contain it); a unit test fails when they differ. After editing the
canonical file, copy it over.

```sh
CI=true yarn workspace @internal/plugin-scaffolder-backend-module-forge-actions test
```
