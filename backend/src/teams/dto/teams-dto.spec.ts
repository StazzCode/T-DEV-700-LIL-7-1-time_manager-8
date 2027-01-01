import {
  ArgumentMetadata,
  BadRequestException,
  ValidationPipe,
} from '@nestjs/common';
import { CreateTeamDto } from './create-team.dto.js';
import { UpdateTeamDto } from './update-team.dto.js';

// Same configuration as the global pipe declared in app.module.ts.
const pipe = new ValidationPipe({ whitelist: true, transform: true });

function bodyMeta(metatype: ArgumentMetadata['metatype']): ArgumentMetadata {
  return { type: 'body', metatype, data: '' };
}

describe('CreateTeamDto', () => {
  it('accepte un payload valide', async () => {
    const value = await pipe.transform(
      { name: 'Opérations', description: 'Équipe ops' },
      bodyMeta(CreateTeamDto),
    );
    expect(value).toMatchObject({ name: 'Opérations' });
  });

  it('rejette un name manquant ou vide', async () => {
    await expect(
      pipe.transform({}, bodyMeta(CreateTeamDto)),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      pipe.transform({ name: '' }, bodyMeta(CreateTeamDto)),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejette une description non textuelle', async () => {
    await expect(
      pipe.transform({ name: 'Ops', description: 42 }, bodyMeta(CreateTeamDto)),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('UpdateTeamDto', () => {
  it('accepte un payload vide', async () => {
    await expect(
      pipe.transform({}, bodyMeta(UpdateTeamDto)),
    ).resolves.toBeInstanceOf(UpdateTeamDto);
  });

  it('rejette un managerId non UUID', async () => {
    await expect(
      pipe.transform({ managerId: 'pas-un-uuid' }, bodyMeta(UpdateTeamDto)),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('accepte un managerId UUID valide', async () => {
    const value = await pipe.transform(
      { managerId: '123e4567-e89b-42d3-a456-426614174000' },
      bodyMeta(UpdateTeamDto),
    );
    expect(value).toMatchObject({
      managerId: '123e4567-e89b-42d3-a456-426614174000',
    });
  });
});
