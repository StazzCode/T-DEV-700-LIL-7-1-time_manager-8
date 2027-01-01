import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PrismaService,
  type LockUsers,
  type Orm,
} from '../prisma/prisma.service.js';
import { getActive } from '../users/active-user.js';

// Who may see whom. Managers reach the members of the teams they lead,
// employees the identity of the people they share a team with.
@Injectable()
export class TeamScopeService {
  constructor(private readonly prisma: PrismaService) {}

  // Members of the teams led by this manager, themselves excluded.
  async supervisedIds(
    managerId: string,
    orm: Orm = this.prisma.orm,
  ): Promise<string[]> {
    const rows = await orm.TeamMember.where((m) =>
      m.team.some((team) => team.managerId.eq(managerId)),
    )
      .select('userId')
      .all();
    return [...new Set(rows.map((r) => r.userId))].filter(
      (id) => id !== managerId,
    );
  }

  // Members of one team, which the manager must lead.
  async memberIds(managerId: string, teamId: string): Promise<string[]> {
    const team = await this.prisma.orm.Team.where({ id: teamId })
      .include('members', (m) => m.select('userId'))
      .first();
    if (!team) throw new NotFoundException('Équipe introuvable.');
    if (team.managerId !== managerId) {
      throw new ForbiddenException('Vous ne dirigez pas cette équipe.');
    }
    return team.members.map((m) => m.userId);
  }

  async assertSupervises(
    managerId: string,
    userId: string,
    orm?: Orm,
  ): Promise<void> {
    if (!(await this.supervisedIds(managerId, orm)).includes(userId)) {
      throw new ForbiddenException(
        "Cette personne n'est pas dans une de vos équipes.",
      );
    }
  }

  // To call first in a transaction that writes for someone else. The checks come after
  // the lock, so the person cannot be deleted or leave the team before the commit.
  async lockSupervised(
    orm: Orm,
    lockUsers: LockUsers,
    managerId: string,
    userId: string,
  ): Promise<void> {
    await lockUsers(userId);
    await getActive(orm, userId);
    await this.assertSupervises(managerId, userId, orm);
  }

  // The user, the members of their teams and the managers of those teams.
  async colleagueIds(userId: string): Promise<string[]> {
    const teams = await this.prisma.orm.Team.where((team) =>
      team.members.some((m) => m.userId.eq(userId)),
    )
      .select('managerId')
      .include('members', (m) => m.select('userId'))
      .all();
    return [
      ...new Set([
        userId,
        ...teams.flatMap((t) => [
          t.managerId,
          ...t.members.map((m) => m.userId),
        ]),
      ]),
    ];
  }
}
