import {
  coreServices,
  createBackendPlugin,
} from '@backstage/backend-plugin-api';
import { createRouter } from './router';
import { AwsSecretsManagerStore } from './stores/aws';
import { KubernetesSecretStore } from './stores/kubernetes';
import { DEFAULT_LIMITS, Limits } from './validation';
import { SecretStore } from './types';

function readLimits(cfg: {
  getOptionalString(k: string): string | undefined;
  getOptionalNumber(k: string): number | undefined;
}): Limits {
  const pattern = cfg.getOptionalString('forge.secrets.teamPattern');
  return {
    ...DEFAULT_LIMITS,
    maxKeys:
      cfg.getOptionalNumber('forge.secrets.maxKeys') ?? DEFAULT_LIMITS.maxKeys,
    maxBytes:
      cfg.getOptionalNumber('forge.secrets.maxBytes') ??
      DEFAULT_LIMITS.maxBytes,
    teamPattern: pattern ? new RegExp(pattern) : DEFAULT_LIMITS.teamPattern,
  };
}

/**
 * forge-secrets: POST /api/forge-secrets/:team/:name?env=dev|prod and
 * GET /api/forge-secrets/:team/:name/status. See ADR 0017.
 */
export const forgeSecretsPlugin = createBackendPlugin({
  pluginId: 'forge-secrets',
  register(env) {
    env.registerInit({
      deps: {
        httpRouter: coreServices.httpRouter,
        httpAuth: coreServices.httpAuth,
        userInfo: coreServices.userInfo,
        logger: coreServices.logger,
        config: coreServices.rootConfig,
      },
      async init({ httpRouter, httpAuth, userInfo, logger, config }) {
        const kind =
          config.getOptionalString('forge.secrets.store') ?? 'kubernetes';
        let store: SecretStore;
        if (kind === 'aws') {
          store = new AwsSecretsManagerStore({
            region: config.getOptionalString('forge.secrets.aws.region'),
            prefix:
              config.getOptionalString('forge.secrets.aws.prefix') ?? 'forge',
            kmsKeyId: config.getOptionalString('forge.secrets.aws.kmsKeyId'),
          });
        } else if (kind === 'kubernetes') {
          store = new KubernetesSecretStore();
        } else {
          throw new Error(
            `forge.secrets.store must be kubernetes or aws, got ${kind}`,
          );
        }
        logger.info(`forge-secrets using the ${kind} store`);
        httpRouter.use(
          createRouter({
            httpAuth,
            userInfo,
            logger,
            store,
            platformGroup:
              config.getOptionalString('forge.secrets.platformGroup') ??
              'platform',
            limits: readLimits(config),
          }),
        );
      },
    });
  },
});
