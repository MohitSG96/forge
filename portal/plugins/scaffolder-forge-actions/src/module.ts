import {
  coreServices,
  createBackendModule,
} from '@backstage/backend-plugin-api';
import { scaffolderActionsExtensionPoint } from '@backstage/plugin-scaffolder-node';
import { createByoRepoCredentialsAction } from './actions/byo/repoCredentials';
import { createGitopsAddAppAction } from './actions/gitops/addApp';
import { createGrafanaCreateDashboardAction } from './actions/grafana/createDashboard';
import { createKeycloakCreateClientAction } from './actions/keycloak/createClient';

/**
 * Registers the Forge scaffolder actions. Their settings (forge.keycloak, forge.grafana,
 * forge.gitops) are read when an action runs, so the portal starts without them.
 */
export const scaffolderModuleForgeActions = createBackendModule({
  pluginId: 'scaffolder',
  moduleId: 'forge-actions',
  register(reg) {
    reg.registerInit({
      deps: {
        scaffolder: scaffolderActionsExtensionPoint,
        config: coreServices.rootConfig,
      },
      async init({ scaffolder, config }) {
        scaffolder.addActions(
          createKeycloakCreateClientAction({ config }),
          createGrafanaCreateDashboardAction({ config }),
          createGitopsAddAppAction({ config }),
          createByoRepoCredentialsAction({ config }),
        );
      },
    });
  },
});
