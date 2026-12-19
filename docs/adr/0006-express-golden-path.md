# 0006. Express.js golden path alongside NestJS

- **Status:** Accepted
- **Date:** 2026-12-19

## Context
The design has one Node.js service template, `nestjs-service`. NestJS brings modules,
decorators and dependency injection, which suit larger APIs but are heavy for small services
(webhooks, adapters, BFFs) and unfamiliar to teams that already write plain Express. Teams
without a fitting golden path tend to hand-roll services that miss the service contract.

## Decision
Add `templates/express-service` in week 3, next to `nestjs-service`:
- **Stack:** Node.js 22, Express 5, TypeScript (strict, ESM), zod for request validation,
  Prisma + PostgreSQL, `prom-client` for metrics, `jose` for Keycloak JWT validation against
  the realm JWKS, Vitest + Supertest.
- **Same contract.** It honours [the service contract](../architecture/service-contract.md)
  exactly as NestJS and FastAPI do: ports, probe paths, metrics, JWT, labels and catalog
  annotations. From the outside the three are indistinguishable.
- **Shared pieces.** The Helm chart, `Dockerfile` shape, CI caller and catalog-info are kept
  identical to `nestjs-service` except for the build commands, so a contract change touches
  both Node templates the same way.

## Alternatives considered
- **NestJS only:** one Node path to maintain, but no lightweight option.
- **Fastify instead of Express:** faster and schema-first, but Express is what most teams
  already know, which is the point of this template.
- **A "minimal" flag on the NestJS template:** fewer folders, but still NestJS underneath and
  more conditional logic in one skeleton.

## Consequences
- Week 3 delivers two templates. NestJS is built first; Express reuses its chart, CI and
  catalog files, so the second template is mostly the application skeleton.
- Every contract change now has three service templates to update (NestJS, Express, FastAPI).
- The demo can show two stacks producing the same dashboard, probes and SSO.
