import { buildApp } from './app.js';

async function start() {
  const { app, ctx } = await buildApp();
  await app.listen({ host: ctx.config.host, port: ctx.config.port });
  ctx.telemetry.logger.info(
    { host: ctx.config.host, port: ctx.config.port, storageMode: ctx.db.mode },
    'Pass It On API listening',
  );
}

start().catch((err) => {
  console.error('Failed to start Pass It On API:', err);
  process.exit(1);
});
