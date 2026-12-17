# Demo script (3 minutes)

1. Log in to the portal through Keycloak
2. Create `orders-api` from the NestJS template, live
3. Show the generated repo, the CI run and the GitOps PR
4. Open the running service, its Grafana dashboard and its TechDocs page
5. Push a broken build and show the automatic rollback

Before recording: `make up`, confirm all Argo CD apps are healthy, delete any previous
`orders-api` repo/client/dashboard, and pre-warm image caches.
