import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

const pool = new Pool({
  connectionString: process.env['DATABASE_URL'],
});
const adapter = new PrismaPg(pool);

const globalForPrisma = globalThis as unknown as Record<string, unknown>;
const globalKey = '__server_prisma_client__';

function createClient() {
  return new PrismaClient({ adapter });
}

export const prisma =
  (globalForPrisma[globalKey] as ReturnType<typeof createClient>) ?? createClient();

if (process.env['NODE_ENV'] !== 'production') {
  globalForPrisma[globalKey] = prisma;
}
