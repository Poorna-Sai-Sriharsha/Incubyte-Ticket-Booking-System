import 'dotenv/config';
import mongoose from 'mongoose';
import { createApp, createServices } from './app';
import { loadConfig } from './config/env';

async function main(): Promise<void> {
  const config = loadConfig();
  await mongoose.connect(config.mongodbUri);

  const services = createServices({ config, connection: mongoose.connection });
  const app = createApp(services);

  // 0.0.0.0 lets a host such as Render reach the process. Locally the API still answers on
  // 127.0.0.1. Set HOST to override.
  const host = process.env.HOST ?? '0.0.0.0';
  const server = app.listen(config.port, host, () => {
    console.log(`API listening on http://${host}:${config.port}`);
  });

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`${signal} received, closing the server`);
    server.close();
    await mongoose.disconnect();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((error: unknown) => {
  console.error('The server could not start:', error instanceof Error ? error.message : error);
  process.exit(1);
});
