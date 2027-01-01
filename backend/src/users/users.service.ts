import { randomBytes, randomUUID } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { or } from '@prisma/orm-postgres/orm-client';
import { hashPassword } from 'better-auth/crypto';
import { audit } from '../audit/audit.js';
import { violatesUnique } from '../prisma/errors.js';
import { PrismaService, type Orm } from '../prisma/prisma.service.js';
import { TeamScopeService } from '../teams/team-scope.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { ListUsersQueryDto } from './dto/list-users-query.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { fullName } from './identity.js';
import { toSummary, toUser } from './user.view.js';

export interface Viewer {
  id: string;
  isManager: boolean;
}

const newPassword = () => randomBytes(12).toString('base64url');

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: TeamScopeService,
  ) {}

  async findAll(viewer: Viewer, { page, pageSize, q }: ListUsersQueryDto) {
    let users = this.prisma.orm.User.where((u) => u.deletedAt.isNull());
    if (!viewer.isManager) {
      const visible = await this.scope.colleagueIds(viewer.id);
      users = users.where((u) => u.id.in(visible));
    }
    if (q) {
      const pattern = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
      users = users.where((u) =>
        or(u.name.ilike(pattern), u.email.ilike(pattern)),
      );
    }

    const [rows, { total }] = await Promise.all([
      users
        .orderBy([
          (u) => u.lastName.asc(),
          (u) => u.firstName.asc(),
          (u) => u.id.asc(),
        ])
        .limit(pageSize)
        .offset((page - 1) * pageSize)
        .all(),
      users.aggregate((a) => ({ total: a.count() })),
    ]);
    return {
      data: rows.map(viewer.isManager ? toUser : toSummary),
      meta: { page, pageSize, total },
    };
  }

  async findOne(viewer: Viewer, id: string) {
    if (viewer.isManager || viewer.id === id) {
      return toUser(await this.getActive(this.prisma.orm, id));
    }
    if (!(await this.scope.colleagueIds(viewer.id)).includes(id)) {
      throw new ForbiddenException(
        "Cette personne n'est pas dans une de vos équipes.",
      );
    }
    return toSummary(await this.getActive(this.prisma.orm, id));
  }

  // Public sign-up is closed: the manager hands the generated password over.
  async create(viewer: Viewer, dto: CreateUserDto) {
    const temporaryPassword = newPassword();
    const password = await hashPassword(temporaryPassword);
    try {
      return await this.prisma.transaction(async (orm) => {
        const user = await orm.User.create({
          email: dto.email,
          name: fullName(dto.firstName, dto.lastName),
          firstName: dto.firstName,
          lastName: dto.lastName,
          phone: dto.phone ?? null,
          ...(dto.role && { role: dto.role }),
          ...(dto.weeklyHours !== undefined && {
            weeklyHours: dto.weeklyHours,
          }),
        });
        await orm.Account.create({
          id: randomUUID(),
          userId: user.id,
          accountId: user.id,
          providerId: 'credential',
          password,
          updatedAt: new Date().toISOString(),
        });
        await this.log(orm, viewer, user.id, 'user.created', {
          role: user.role,
        });
        return { ...toUser(user), temporaryPassword };
      });
    } catch (e) {
      if (violatesUnique(e, 'User_email_key')) {
        throw new ConflictException('Cet email est déjà utilisé.');
      }
      throw e;
    }
  }

  async update(viewer: Viewer, id: string, dto: UpdateUserDto) {
    return this.prisma.transaction(async (orm, lockUsers) => {
      await lockUsers(viewer.id, id);
      await this.assertStillManager(orm, viewer);
      const user = await this.getActive(orm, id);
      if (dto.role && dto.role !== user.role) {
        if (viewer.id === id) {
          throw new ConflictException(
            'Vous ne pouvez pas changer votre propre rôle.',
          );
        }
        if (dto.role === 'employee') await this.assertLeadsNoTeam(orm, id);
        await this.log(orm, viewer, id, 'user.role_changed', {
          before: user.role,
          after: dto.role,
        });
      }

      const firstName = dto.firstName ?? user.firstName;
      const lastName = dto.lastName ?? user.lastName;
      const updated = await orm.User.where({ id }).update({
        firstName,
        lastName,
        // Shown by the Better Auth session, always derived from the two fields above.
        name: fullName(firstName, lastName),
        phone: dto.phone === undefined ? user.phone : dto.phone,
        role: dto.role ?? user.role,
        weeklyHours: dto.weeklyHours ?? user.weeklyHours,
      });
      return toUser(updated!);
    });
  }

  // Time entries must be kept, so the row stays: personal data is erased (GDPR) and access removed.
  async remove(viewer: Viewer, id: string) {
    if (viewer.id === id) {
      throw new ConflictException(
        'Vous ne pouvez pas supprimer votre propre compte.',
      );
    }
    return this.prisma.transaction(async (orm, lockUsers) => {
      await lockUsers(viewer.id, id);
      await this.assertStillManager(orm, viewer);
      await this.getActive(orm, id);
      await this.assertLeadsNoTeam(orm, id);
      // Nobody could close it once the account is gone.
      const open = orm.TimeEntry.where({ userId: id }).where((e) =>
        e.clockOut.isNull(),
      );
      if (await open.first()) {
        throw new ConflictException(
          "Cette personne a une session de pointage ouverte : fermez-la d'abord.",
        );
      }

      const deletedAt = new Date().toISOString();
      await orm.User.where({ id }).update({
        email: `deleted-${id}@anonymized.invalid`,
        firstName: 'Compte',
        lastName: 'supprimé',
        name: fullName('Compte', 'supprimé'),
        phone: null,
        image: null,
        deletedAt,
      });
      await orm.Session.where({ userId: id }).deleteAndCount();
      await orm.Account.where({ userId: id }).deleteAndCount();
      await orm.TeamMember.where({ userId: id }).deleteAndCount();
      await eraseReasons(orm, id);
      await this.log(orm, viewer, id, 'user.deleted');
      return { id, deletedAt };
    });
  }

  async resetPassword(viewer: Viewer, id: string) {
    const temporaryPassword = newPassword();
    const password = await hashPassword(temporaryPassword);
    return this.prisma.transaction(async (orm, lockUsers) => {
      await lockUsers(viewer.id, id);
      await this.assertStillManager(orm, viewer);
      const user = await this.getActive(orm, id);
      if (user.role === 'manager') {
        throw new ForbiddenException(
          "Le mot de passe d'un manager ne peut pas être réinitialisé ici.",
        );
      }
      const account = { userId: id, providerId: 'credential' };
      const updatedAt = new Date().toISOString();
      const updated = await orm.Account.where(account).update({
        password,
        updatedAt,
      });
      if (!updated) {
        await orm.Account.create({
          ...account,
          id: randomUUID(),
          accountId: id,
          password,
          updatedAt,
        });
      }
      await orm.Session.where({ userId: id }).deleteAndCount();
      await this.log(orm, viewer, id, 'user.password_reset');
      return { temporaryPassword };
    });
  }

  // No personal data in `changes`: the log is kept after an account is anonymized.
  private log(
    orm: Orm,
    viewer: Viewer,
    id: string,
    action: string,
    changes: object = {},
  ) {
    return audit(orm, {
      actorId: viewer.id,
      action,
      entity: 'User',
      entityId: id,
      changes,
    });
  }

  // The session was checked before the lock: a colleague may have just demoted the viewer.
  // Without this, two managers demoting each other would leave none.
  private async assertStillManager(orm: Orm, viewer: Viewer) {
    const row = await orm.User.first({ id: viewer.id });
    if (row?.role !== 'manager' || row.deletedAt) {
      throw new ForbiddenException("Vous n'avez plus le rôle manager.");
    }
  }

  private async getActive(orm: Orm, id: string) {
    const user = await orm.User.first({ id });
    if (!user || user.deletedAt) {
      throw new NotFoundException('Utilisateur introuvable.');
    }
    return user;
  }

  private async assertLeadsNoTeam(orm: Orm, id: string) {
    if (await orm.Team.where({ managerId: id }).first()) {
      throw new ConflictException(
        "Cette personne dirige encore une équipe : confiez-la d'abord à un autre manager.",
      );
    }
  }
}

// The hours are kept, not what the person wrote about them: it can tell about their life.
async function eraseReasons(orm: Orm, userId: string) {
  const requests = orm.CorrectionRequest.where({ requesterId: userId });
  await requests.where({ status: 'pending' }).deleteAndCount();
  await requests.updateAndCount({ reason: '', reviewComment: null });

  const entries = await orm.TimeEntry.where({ userId }).select('id').all();
  const events = await orm.AuditLog.where({ entity: 'TimeEntry' })
    .where((a) => a.entityId.in(entries.map((e) => e.id)))
    .all();
  for (const { id, changes } of events) {
    const details = JSON.parse(changes ?? '{}') as { reason?: string };
    if (!details.reason) continue;
    await orm.AuditLog.where({ id }).updateAndCount({
      changes: JSON.stringify({ ...details, reason: null }),
    });
  }
}
