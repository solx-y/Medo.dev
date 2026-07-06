export const logger = {
  info: (obj: Record<string, unknown> | string, msg?: string) => {
    const message = typeof obj === 'string' ? obj : msg ?? 'info';
    console.log(JSON.stringify({ level: 'info', message, ...obj }));
  },
  warn: (obj: Record<string, unknown> | string, msg?: string) => {
    const message = typeof obj === 'string' ? obj : msg ?? 'warn';
    console.warn(JSON.stringify({ level: 'warn', message, ...obj }));
  },
  error: (obj: Record<string, unknown> | string, msg?: string) => {
    const message = typeof obj === 'string' ? obj : msg ?? 'error';
    console.error(JSON.stringify({ level: 'error', message, ...obj }));
  },
};
