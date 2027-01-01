import {
  ArgumentMetadata,
  BadRequestException,
  ValidationPipe,
} from '@nestjs/common';
import { CreateUserDto } from './create-user.dto.js';
import { UpdateUserDto } from './update-user.dto.js';
import { PaginationQueryDto } from '../../common/pagination-query.dto.js';

// Same configuration as the global pipe declared in app.module.ts.
const pipe = new ValidationPipe({ whitelist: true, transform: true });

function bodyMeta(metatype: ArgumentMetadata['metatype']): ArgumentMetadata {
  return { type: 'body', metatype, data: '' };
}

function queryMeta(metatype: ArgumentMetadata['metatype']): ArgumentMetadata {
  return { type: 'query', metatype, data: '' };
}

describe('CreateUserDto', () => {
  const valid = {
    email: 'ada@example.com',
    firstName: 'Ada',
    lastName: 'Lovelace',
  };

  it('accepte un payload valide', async () => {
    const value = await pipe.transform(
      { ...valid, role: 'manager', weeklyHours: 35 },
      bodyMeta(CreateUserDto),
    );
    expect(value).toMatchObject({
      email: 'ada@example.com',
      firstName: 'Ada',
      role: 'manager',
      weeklyHours: 35,
    });
  });

  it('rejette un email invalide', async () => {
    await expect(
      pipe.transform(
        { ...valid, email: 'pas-un-email' },
        bodyMeta(CreateUserDto),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejette un firstName manquant', async () => {
    await expect(
      pipe.transform(
        { email: valid.email, lastName: valid.lastName },
        bodyMeta(CreateUserDto),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejette un role hors enum', async () => {
    await expect(
      pipe.transform({ ...valid, role: 'admin' }, bodyMeta(CreateUserDto)),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejette weeklyHours hors des bornes 0-48', async () => {
    await expect(
      pipe.transform({ ...valid, weeklyHours: 49 }, bodyMeta(CreateUserDto)),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      pipe.transform({ ...valid, weeklyHours: -1 }, bodyMeta(CreateUserDto)),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('ignore les champs inconnus (whitelist)', async () => {
    const value = await pipe.transform(
      { ...valid, isAdmin: true },
      bodyMeta(CreateUserDto),
    );
    expect(value).not.toHaveProperty('isAdmin');
  });
});

describe('UpdateUserDto', () => {
  it('accepte un payload vide', async () => {
    await expect(
      pipe.transform({}, bodyMeta(UpdateUserDto)),
    ).resolves.toBeInstanceOf(UpdateUserDto);
  });

  it('rejette un role invalide', async () => {
    await expect(
      pipe.transform({ role: 'admin' }, bodyMeta(UpdateUserDto)),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('PaginationQueryDto', () => {
  it('applique les valeurs par défaut', async () => {
    const value = await pipe.transform({}, queryMeta(PaginationQueryDto));
    expect(value).toMatchObject({ page: 1, pageSize: 20 });
  });

  it('convertit les paramètres query en nombres', async () => {
    const value = await pipe.transform(
      { page: '2', pageSize: '50' },
      queryMeta(PaginationQueryDto),
    );
    expect(value).toMatchObject({ page: 2, pageSize: 50 });
  });

  it('rejette page hors bornes ou non entière', async () => {
    for (const page of ['0', '-3', 'abc', '2.5']) {
      await expect(
        pipe.transform({ page }, queryMeta(PaginationQueryDto)),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('rejette pageSize hors bornes 1-100', async () => {
    for (const pageSize of ['0', '101', 'abc']) {
      await expect(
        pipe.transform({ pageSize }, queryMeta(PaginationQueryDto)),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});
