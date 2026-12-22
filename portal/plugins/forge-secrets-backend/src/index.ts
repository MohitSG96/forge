/**
 * Forge secrets intake backend plugin (pluginId forge-secrets).
 *
 * @packageDocumentation
 */
export { forgeSecretsPlugin as default } from './plugin';
export { createRouter } from './router';
export type { SecretStore, SecretTarget, SecretStatus } from './types';
