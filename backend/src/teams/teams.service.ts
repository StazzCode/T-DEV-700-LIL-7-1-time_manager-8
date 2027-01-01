import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { or } from '@prisma/orm-postgres/orm-client';
import type { PaginationQueryDto } from '../common/pagination-query.dto.js';
import { violatesUnique } from '../prisma/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toSummary } from '../users/user.view.js';
import { CreateTeamDto } from './dto/create-team.dto.js';
import { UpdateTeamDto } from './dto/update-team.dto.js';

const SUMMARY = ['id', 'email', 'firstName', 'lastName', 'role'] as const;

@Injectable()
export class TeamsService {
  constructor(private readonly prisma: PrismaService) {}

  // Teams the viewer leads or belongs to.
  async findAll(viewerId: string, { page, pageSize }: PaginationQueryDto) {
    const teams = this.prisma.orm.Team.where((t) =>
      or(
        t.managerId.eq(viewerId),
        t.members.some((m) => m.userId.eq(viewerId)),
      ),
    );
    const [rows, { total }] = await Promise.all([
      teams
        .include('manager', (u) => u.select(...SUMMARY))
        .include('members', (m) => m.count())
        .orderBy((t) => t.name.asc())
        .limit(pageSize)
        .offset((page - 1) * pageSize)
        .all(),
      teams.aggregate((a) => ({ total: a.count() })),
    ]);
    return {
      data: rows.map(({ members, ...team }) => toTeam(team, members)),
      meta: { page, pageSize, total },
    };
  }

  async findOne(viewerId: string, id: string) {
    const team = await this.detail(id);
    if (
      team.manager.id !== viewerId &&
      !team.members.some((m) => m.id === viewerId)
    ) {
      throw new ForbiddenException("Vous ne faites pas partie de l'équipe.");
    }
    return team;
  }

  async create(authorId: string, dto: CreateTeamDto) {
    const managerId = dto.managerId ?? authorId;
    await this.assertIsManager(managerId);
    const { id } = await uniqueName(() =>
      this.prisma.orm.Team.create({
        name: dto.name,
        description: dto.description ?? null,
        managerId,
      }),
    );
    return this.detail(id);
  }

  async update(viewerId: string, id: string, dto: UpdateTeamDto) {
    const team = await this.getLedBy(viewerId, id);
    if (dto.managerId) await this.assertIsManager(dto.managerId);
    const managerId = dto.managerId ?? team.managerId;
    await uniqueName(() =>
      this.prisma.transaction(async (orm) => {
        await orm.Team.where({ id }).update({
          name: dto.name ?? team.name,
          description:
            dto.description === undefined ? team.description : dto.description,
          managerId,
        });
        // One leads a team or belongs to it, not both.
        await orm.TeamMember.where({
          teamId: id,
          userId: managerId,
        }).deleteAndCount();
      }),
    );
    return this.detail(id);
  }

  async remove(viewerId: string, id: string) {
    await this.getLedBy(viewerId, id);
    await this.prisma.orm.Team.where({ id }).deleteAndCount();
  }

  async addMember(viewerId: string, id: string, userId: string) {
    const team = await this.getLedBy(viewerId, id);
    if (team.managerId === userId) {
      throw new ConflictException("Cette personne dirige déjà l'équipe.");
    }
    const user = await this.prisma.orm.User.first({ id: userId });
    if (!user || user.deletedAt) {
      throw new NotFoundException('Utilisateur introuvable.');
    }
    try {
      await this.prisma.orm.TeamMember.create({ teamId: id, userId });
    } catch (e) {
      if (violatesUnique(e, 'TeamMember_pkey')) {
        throw new ConflictException("Cette personne est déjà dans l'équipe.");
      }
      throw e;
    }
    return this.detail(id);
  }

  async removeMember(viewerId: string, id: string, userId: string) {
    await this.getLedBy(viewerId, id);
    const removed = await this.prisma.orm.TeamMember.where({
      teamId: id,
      userId,
    }).deleteAndCount();
    if (!removed) {
      throw new NotFoundException("Cette personne n'est pas dans l'équipe.");
    }
  }

  // 403 unless the viewer leads the team.
  async getLedBy(viewerId: string, id: string) {
    const team = await this.prisma.orm.Team.first({ id });
    if (!team) throw new NotFoundException('Équipe introuvable.');
    if (team.managerId !== viewerId) {
      throw new ForbiddenException('Vous ne dirigez pas cette équipe.');
    }
    return team;
  }

  private async detail(id: string) {
    const row = await this.prisma.orm.Team.where({ id })
      .include('manager', (u) => u.select(...SUMMARY))
      .include('members', (m) =>
        m
          .include('user', (u) => u.select(...SUMMARY))
          .orderBy([
            (x) => x.user.lastName.asc(),
            (x) => x.user.firstName.asc(),
          ]),
      )
      .first();
    if (!row) throw new NotFoundException('Équipe introuvable.');
    const { members, ...team } = row;
    return {
      ...toTeam(team, members.length),
      members: members.map((m) => ({
        ...toSummary(m.user!),
        joinedAt: new Date(m.joinedAt).toISOString(),
      })),
    };
  }

  private async assertIsManager(userId: string) {
    const user = await this.prisma.orm.User.first({ id: userId });
    if (!user || user.deletedAt || user.role !== 'manager') {
      throw new BadRequestException(
        "La personne qui dirige l'équipe doit avoir le rôle manager.",
      );
    }
  }
}

function toTeam(
  team: {
    id: string;
    name: string;
    description: string | null;
    createdAt: string;
    manager: Parameters<typeof toSummary>[0] | null;
  },
  memberCount: number,
) {
  return {
    id: team.id,
    name: team.name,
    description: team.description,
    manager: toSummary(team.manager!),
    memberCount,
    createdAt: new Date(team.createdAt).toISOString(),
  };
}

async function uniqueName<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (e) {
    if (violatesUnique(e, 'Team_name_key')) {
      throw new ConflictException("Ce nom d'équipe est déjà pris.");
    }
    throw e;
  }
}
