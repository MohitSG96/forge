import { Reflector } from '@nestjs/core';

export const TOKEN_VERIFIER = Symbol('TOKEN_VERIFIER');

/** Skips authentication: probes, metrics. */
export const Public = Reflector.createDecorator<true>({ transform: () => true });

/** Requires a Keycloak role, e.g. @RequireRole(roles.read). */
export const RequireRole = Reflector.createDecorator<string>();
