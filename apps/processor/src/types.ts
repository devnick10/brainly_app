import type { ExtendedPrismaClient } from '@brainly/db';
import type { Ai } from '@cloudflare/workers-types';

export type Bindings = {
  DATABASE_URL: string;
  AI: Ai;
};

export type AppContext = {
  Bindings: Bindings;
  Variables: {
    prisma: ExtendedPrismaClient;
  };
};
