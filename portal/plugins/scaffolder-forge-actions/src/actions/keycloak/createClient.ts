import { Config } from '@backstage/config';
import { NotFoundError } from '@backstage/errors';
import { createTemplateAction } from '@backstage/plugin-scaffolder-node';
import {
  issuerUrl,
  keycloakPublicSettings,
  readKeycloakSettings,
} from '../../config';
import { createHttpClient } from '../../lib/http';
import { parseInput, serviceName, teamName, ZodImpl } from '../../lib/input';

export const KEYCLOAK_CREATE_CLIENT_ID = 'forge:keycloak:create-client';

const inputShape = {
  name: serviceName,
  team: teamName,
  redirectBaseUrl: (z: ZodImpl) =>
    z
      .string()
      .url()
      .regex(/^https?:\/\/[^/?#]+\/?$/, 'must be an origin without a path')
      .describe(
        'Origin of the service, e.g. https://orders-api.dev.forge.localtest.me. ' +
          'Redirect URI <origin>/docs/* and web origin <origin> are registered.',
      ),
};

interface ClientRepresentation {
  id?: string;
  clientId?: string;
  redirectUris?: string[];
  webOrigins?: string[];
  attributes?: Record<string, string>;
  [key: string]: unknown;
}

interface RoleRepresentation {
  id?: string;
  name?: string;
  description?: string;
}

interface GroupRepresentation {
  id?: string;
  name?: string;
  subGroups?: GroupRepresentation[];
}

const PKCE_ATTRIBUTE = 'pkce.code.challenge.method';

export const roleNames = (name: string) => [`${name}:read`, `${name}:write`];

function findGroup(
  groups: GroupRepresentation[] | undefined,
  name: string,
): GroupRepresentation | undefined {
  for (const group of groups ?? []) {
    if (group.name === name) return group;
    const nested = findGroup(group.subGroups, name);
    if (nested) return nested;
  }
  return undefined;
}

export function createKeycloakCreateClientAction(options: { config: Config }) {
  const { config } = options;
  const http = createHttpClient('Keycloak');

  return createTemplateAction({
    id: KEYCLOAK_CREATE_CLIENT_ID,
    description:
      'Creates (or completes) the Keycloak client for a service in realm forge: a public ' +
      'client with the authorization code flow and PKCE S256, redirect URI <redirectBaseUrl>/docs/* ' +
      'and web origin <redirectBaseUrl>; client roles <name>:read and <name>:write, both mapped ' +
      'to the owning team group. Idempotent: an existing client only gets what is missing. ' +
      'Outputs: clientId (the service name, also the JWT audience), issuerUrl ' +
      '(<keycloak>/realms/forge) and roles. Supports dry-run (no Keycloak calls).',
    examples: [
      {
        description:
          'Create the client for orders-api owned by team-orders. Outputs ' +
          'clientId "orders-api", issuerUrl "https://keycloak.forge.localtest.me/realms/forge", ' +
          'roles ["orders-api:read", "orders-api:write"].',
        example: [
          'steps:',
          '  - id: keycloak',
          '    name: Create the Keycloak client',
          '    action: forge:keycloak:create-client',
          '    input:',
          '      name: orders-api',
          '      team: team-orders',
          '      redirectBaseUrl: https://orders-api.dev.forge.localtest.me',
        ].join('\n'),
      },
    ],
    supportsDryRun: true,
    schema: {
      input: inputShape,
      output: {
        clientId: z =>
          z
            .string()
            .describe('Keycloak client ID; use it as the OIDC audience'),
        issuerUrl: z =>
          z.string().describe('OIDC issuer URL of the realm (OIDC_ISSUER_URL)'),
        roles: z =>
          z
            .array(z.string())
            .describe('Client roles: <name>:read, <name>:write'),
      },
    },
    async handler(ctx) {
      const input = parseInput(inputShape, ctx.input);
      const origin = input.redirectBaseUrl.replace(/\/+$/, '');
      const roles = roleNames(input.name);

      if (ctx.isDryRun) {
        const settings = keycloakPublicSettings(config);
        ctx.logger.info(
          `Dry run: would ensure public client ${input.name} in realm ${settings.realm} ` +
            `with roles ${roles.join(', ')} mapped to group ${input.team}`,
        );
        ctx.output('clientId', input.name);
        ctx.output('issuerUrl', issuerUrl(settings));
        ctx.output('roles', roles);
        return;
      }

      const settings = readKeycloakSettings(config);
      const { signal } = ctx;
      const realmPath = encodeURIComponent(settings.realm);
      const admin = `${settings.baseUrl}/admin/realms/${realmPath}`;

      const tokenResponse = await http<{ access_token?: string }>(
        `${settings.baseUrl}/realms/${realmPath}/protocol/openid-connect/token`,
        {
          method: 'POST',
          form: {
            grant_type: 'client_credentials',
            client_id: settings.clientId,
            client_secret: settings.clientSecret,
          },
          signal,
        },
      );
      const token = tokenResponse.body?.access_token;
      if (!token) {
        throw new Error('Keycloak token endpoint returned no access_token');
      }

      // 1. Client: look up by clientId, create if missing, otherwise add only what is missing.
      const findClient = async () => {
        const { body } = await http<ClientRepresentation[]>(
          `${admin}/clients?clientId=${encodeURIComponent(
            input.name,
          )}&search=false`,
          { token, signal },
        );
        return (body ?? []).find(c => c.clientId === input.name);
      };

      const redirectUri = `${origin}/docs/*`;
      let client = await findClient();
      if (!client) {
        await http(`${admin}/clients`, {
          method: 'POST',
          token,
          signal,
          json: {
            clientId: input.name,
            name: input.name,
            description: `Created by the Forge scaffolder for ${input.name} (owner: ${input.team})`,
            enabled: true,
            protocol: 'openid-connect',
            publicClient: true,
            standardFlowEnabled: true,
            implicitFlowEnabled: false,
            directAccessGrantsEnabled: false,
            serviceAccountsEnabled: false,
            redirectUris: [redirectUri],
            webOrigins: [origin],
            attributes: { [PKCE_ATTRIBUTE]: 'S256' },
          },
        });
        client = await findClient();
        if (!client?.id) {
          throw new Error(
            `Keycloak client ${input.name} was created but cannot be read back`,
          );
        }
        ctx.logger.info(`Created Keycloak client ${input.name}`);
      } else {
        if (!client.id) {
          throw new Error(`Keycloak client ${input.name} has no id`);
        }
        const { body: full } = await http<ClientRepresentation>(
          `${admin}/clients/${client.id}`,
          { token, signal },
        );
        const current = full ?? client;
        const added: string[] = [];
        const redirectUris = [...(current.redirectUris ?? [])];
        if (!redirectUris.includes(redirectUri)) {
          redirectUris.push(redirectUri);
          added.push(`redirect URI ${redirectUri}`);
        }
        const webOrigins = [...(current.webOrigins ?? [])];
        if (!webOrigins.includes(origin) && !webOrigins.includes('+')) {
          webOrigins.push(origin);
          added.push(`web origin ${origin}`);
        }
        const attributes = { ...(current.attributes ?? {}) };
        if (!attributes[PKCE_ATTRIBUTE]) {
          attributes[PKCE_ATTRIBUTE] = 'S256';
          added.push('PKCE S256');
        }
        if (added.length > 0) {
          await http(`${admin}/clients/${client.id}`, {
            method: 'PUT',
            token,
            signal,
            json: { ...current, redirectUris, webOrigins, attributes },
          });
          ctx.logger.info(
            `Keycloak client ${input.name} exists; added ${added.join(', ')}`,
          );
        } else {
          ctx.logger.info(
            `Keycloak client ${input.name} already exists and is complete`,
          );
        }
      }
      const clientUuid = client.id;

      // 2. Client roles <name>:read and <name>:write.
      const roleReps: RoleRepresentation[] = [];
      for (const role of roles) {
        const rolePath = `${admin}/clients/${clientUuid}/roles/${encodeURIComponent(
          role,
        )}`;
        let existing = (
          await http<RoleRepresentation>(rolePath, {
            token,
            signal,
            allow: [404],
          })
        ).body;
        if (!existing) {
          await http(`${admin}/clients/${clientUuid}/roles`, {
            method: 'POST',
            token,
            signal,
            json: {
              name: role,
              description: `${
                role.endsWith(':read') ? 'Read' : 'Write'
              } access to ${input.name}`,
            },
          });
          existing = (
            await http<RoleRepresentation>(rolePath, { token, signal })
          ).body;
          ctx.logger.info(`Created client role ${role}`);
        }
        if (!existing?.id) {
          throw new Error(`Keycloak client role ${role} cannot be read back`);
        }
        roleReps.push({ id: existing.id, name: existing.name ?? role });
      }

      // 3. Map both roles to the owning team's group.
      const { body: groups } = await http<GroupRepresentation[]>(
        `${admin}/groups?search=${encodeURIComponent(input.team)}&exact=true`,
        { token, signal },
      );
      const group = findGroup(groups, input.team);
      if (!group?.id) {
        throw new NotFoundError(
          `Keycloak group "${input.team}" not found in realm ${settings.realm}; ` +
            'create it (realm config) or pick an owner that has a Keycloak group',
        );
      }
      const mappingPath = `${admin}/groups/${group.id}/role-mappings/clients/${clientUuid}`;
      const { body: mapped } = await http<RoleRepresentation[]>(mappingPath, {
        token,
        signal,
      });
      const mappedNames = new Set((mapped ?? []).map(r => r.name));
      const toMap = roleReps.filter(r => !mappedNames.has(r.name));
      if (toMap.length > 0) {
        await http(mappingPath, { method: 'POST', token, signal, json: toMap });
        ctx.logger.info(
          `Mapped ${toMap.map(r => r.name).join(', ')} to group ${input.team}`,
        );
      } else {
        ctx.logger.info(`Group ${input.team} already has both client roles`);
      }

      ctx.output('clientId', input.name);
      ctx.output('issuerUrl', issuerUrl(settings));
      ctx.output('roles', roles);
    },
  });
}
