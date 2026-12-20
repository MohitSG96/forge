/**
 * Forge scaffolder actions: forge:keycloak:create-client, forge:grafana:create-dashboard and
 * forge:gitops:add-app, as a backend module for the scaffolder plugin.
 *
 * @packageDocumentation
 */

export { scaffolderModuleForgeActions as default } from './module';
export { createKeycloakCreateClientAction } from './actions/keycloak/createClient';
export { createGrafanaCreateDashboardAction } from './actions/grafana/createDashboard';
export { createGitopsAddAppAction } from './actions/gitops/addApp';
