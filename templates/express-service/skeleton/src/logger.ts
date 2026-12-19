import type { IncomingMessage } from 'node:http';
import { pino, stdTimeFunctions, type Logger } from 'pino';
import type { Options } from 'pino-http';

const quietPaths = new Set(['/healthz', '/readyz', '/metrics']);

/** JSON lines with level, msg, time (ISO 8601) and trace_id when the request carries one. */
export function createLogger(level: string): Logger {
  return pino({
    level,
    messageKey: 'msg',
    timestamp: stdTimeFunctions.isoTime,
    base: undefined,
    formatters: { level: (label) => ({ level: label }) },
    redact: ['req.headers.authorization', 'req.headers.cookie'],
  });
}

/** The trace ID from a W3C `traceparent` header (00-<trace id>-<span id>-<flags>). */
export function traceIdOf(req: IncomingMessage): string | undefined {
  const header = req.headers.traceparent;
  if (typeof header !== 'string') return undefined;
  return /^[\da-f]{2}-([\da-f]{32})-[\da-f]{16}-[\da-f]{2}$/.exec(header)?.[1];
}

/** Request logging: one line per request, trace_id on every line logged for it. */
export function httpLoggerOptions(logger: Logger): Options {
  return {
    logger,
    customProps: (req) => {
      const traceId = traceIdOf(req);
      return traceId ? { trace_id: traceId } : {};
    },
    autoLogging: { ignore: (req) => quietPaths.has(req.url ?? '') },
  };
}
