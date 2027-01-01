import { NotFoundException } from '@nestjs/common';
import type { Orm } from '../prisma/prisma.service.js';

// 404 for an unknown account and for a deleted one alike.
export async function getActive(orm: Orm, id: string) {
  const user = await orm.User.first({ id });
  if (!user || user.deletedAt) {
    throw new NotFoundException('Utilisateur introuvable.');
  }
  return user;
}
