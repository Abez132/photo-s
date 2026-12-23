import bcrypt from 'bcryptjs';
import { prisma } from './index.js';

/**
 * Demo data for the presentation. Uses only synthetic accounts and no real
 * personal data, as required by the assignment rules.
 */
const PASSWORD = 'Password123!';

async function main() {
  const passwordHash = bcrypt.hashSync(PASSWORD, 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@gallery.local' },
    update: {},
    create: {
      email: 'admin@gallery.local',
      name: 'Gallery Admin',
      passwordHash,
      role: 'ADMIN',
    },
  });

  const owner = await prisma.user.upsert({
    where: { email: 'meron@gallery.local' },
    update: {},
    create: {
      email: 'meron@gallery.local',
      name: 'Meron Tesfaye',
      passwordHash,
      role: 'OWNER',
    },
  });

  await prisma.user.upsert({
    where: { email: 'viewer@gallery.local' },
    update: {},
    create: {
      email: 'viewer@gallery.local',
      name: 'Dawit Bekele',
      passwordHash,
      role: 'VIEWER',
    },
  });

  const albums = [
    {
      title: 'Addis Through the Lens',
      description: 'A small exhibition of street photography from Piassa and Merkato.',
      purpose: 'EXHIBITION' as const,
      visibility: 'PUBLIC' as const,
    },
    {
      title: 'Hanna & Yonas - Wedding',
      description: 'Wedding ceremony, Bole, December 2026.',
      purpose: 'WEDDING' as const,
      visibility: 'PRIVATE' as const,
    },
    {
      title: 'Class of 2026 Group Photos',
      description: 'Software Engineering graduation group shots.',
      purpose: 'GROUP' as const,
      visibility: 'PUBLIC' as const,
    },
  ];

  for (const album of albums) {
    const existing = await prisma.album.findFirst({
      where: { title: album.title, ownerId: owner.id },
    });
    if (!existing) {
      await prisma.album.create({ data: { ...album, ownerId: owner.id } });
    }
  }

  console.log('Seed complete.');
  console.log(`  ADMIN       admin@gallery.local  / ${PASSWORD}`);
  console.log(`  OWNER       meron@gallery.local  / ${PASSWORD}`);
  console.log(`  VIEWER      viewer@gallery.local / ${PASSWORD}`);
  console.log(`  owner id: ${owner.id}   admin id: ${admin.id}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
