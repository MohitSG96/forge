/** Identity of this service, used in the OpenAPI document and for role names. */
export const service = {
  name: '${{ values.name }}',
  description: ${{ values.description | dump }},
  version: '0.1.0',
} as const;

/** Keycloak roles created by the scaffolder (service contract, "Auth"). */
export const roles = {
  read: `${service.name}:read`,
  write: `${service.name}:write`,
} as const;
