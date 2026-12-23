import { createService } from '@gallery/common';
import { definition } from './service.js';

const service = createService(definition);
await service.start();

async function shutdown(signal: string) {
  await service.stop();
  console.log(JSON.stringify({ level: 'info', component: 'worker', message: 'shutdown', signal }));
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
