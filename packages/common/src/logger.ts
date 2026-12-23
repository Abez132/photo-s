import { env } from './env.js';

type Level = 'debug' | 'info' | 'warn' | 'error';

const LEVELS: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const threshold = LEVELS[(env.logLevel as Level) in LEVELS ? (env.logLevel as Level) : 'info'];

function write(level: Level, component: string, message: string, context?: Record<string, unknown>) {
  if (LEVELS[level] < threshold) return;
  const line = {
    ts: new Date().toISOString(),
    level,
    component,
    message,
    ...(context ?? {}),
  };
  const target = level === 'error' || level === 'warn' ? console.error : console.log;
  target(JSON.stringify(line));
}

/** Minimal structured logger; one JSON object per line so logs stay greppable. */
export function createLogger(component: string) {
  return {
    debug: (message: string, context?: Record<string, unknown>) => write('debug', component, message, context),
    info: (message: string, context?: Record<string, unknown>) => write('info', component, message, context),
    warn: (message: string, context?: Record<string, unknown>) => write('warn', component, message, context),
    error: (message: string, context?: Record<string, unknown>) => write('error', component, message, context),
  };
}

export type Logger = ReturnType<typeof createLogger>;
