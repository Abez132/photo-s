import { closeEventBus, createService, prisma } from '@gallery/common';
import { definition } from './service.js';

const service = createService(definition);
await service.start();

async function shutdown(signal: string) {
  await service.stop();
  await closeEventBus();
  await prisma.$disconnect();
  console.log(JSON.stringify({ level: 'info', component: 'notification', message: 'shutdown', signal }));
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
