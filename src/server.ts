import cors from '@fastify/cors';
import Fastify from 'fastify';
import { config } from './config.js';
import { closePool } from './db.js';
import { registerRoutes } from './routes.js';

const app = Fastify({ logger: true });

await app.register(cors, {
  origin: true
});

await registerRoutes(app);

const shutdown = async () => {
  await app.close();
  await closePool();
};

process.on('SIGINT', () => {
  shutdown().finally(() => process.exit(0));
});

process.on('SIGTERM', () => {
  shutdown().finally(() => process.exit(0));
});

await app.listen({ port: config.port, host: '0.0.0.0' });
