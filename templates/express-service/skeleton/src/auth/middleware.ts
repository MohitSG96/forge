import type { RequestHandler } from 'express';
import { HttpError } from '../http-error.js';
import { InvalidTokenError, bearerToken, type AccessToken, type TokenVerifier } from './jwt.js';

/**
 * Requires a valid Keycloak access token holding `role`. 401 without a valid token, 403 without
 * the role. The verified token is available as `res.locals.user`.
 */
export function requireRole(verifyToken: TokenVerifier, role: string): RequestHandler {
  return async (req, res, next) => {
    const token = bearerToken(req.headers.authorization);
    if (!token) throw new HttpError(401, 'Bearer token required');

    let user: AccessToken;
    try {
      user = await verifyToken(token);
    } catch (error) {
      if (error instanceof InvalidTokenError) throw new HttpError(401, error.message);
      throw error;
    }

    if (!user.roles.has(role)) throw new HttpError(403, `Role ${role} required`);
    res.locals.user = user;
    next();
  };
}
