import {
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { InvalidTokenError, bearerToken, type AccessToken, type TokenVerifier } from './jwt.js';
import { Public, RequireRole, TOKEN_VERIFIER } from './roles.js';

export type AuthenticatedRequest = Request & { user?: AccessToken };

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(TOKEN_VERIFIER) private readonly verifyToken: TokenVerifier,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride(Public, targets)) return true;

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = bearerToken(req.headers.authorization);
    if (!token) throw new UnauthorizedException('Bearer token required');

    try {
      req.user = await this.verifyToken(token);
    } catch (error) {
      if (error instanceof InvalidTokenError) throw new UnauthorizedException(error.message);
      throw error;
    }

    const role = this.reflector.getAllAndOverride(RequireRole, targets);
    if (role && !req.user.roles.has(role)) throw new ForbiddenException(`Role ${role} required`);
    return true;
  }
}
