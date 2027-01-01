import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Roles, Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { CreateUserDto } from './dto/create-user.dto.js';
import { ListUsersQueryDto } from './dto/list-users-query.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UsersService, type Viewer } from './users.service.js';

const viewer = ({ user }: UserSession): Viewer => ({
  id: user.id,
  isManager: user.role === 'manager',
});

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  findAll(@Session() session: UserSession, @Query() query: ListUsersQueryDto) {
    return this.usersService.findAll(viewer(session), query);
  }

  @Roles(['manager'])
  @Post()
  @Header('Cache-Control', 'no-store')
  create(@Session() session: UserSession, @Body() dto: CreateUserDto) {
    return this.usersService.create(viewer(session), dto);
  }

  @Get(':id')
  findOne(
    @Session() session: UserSession,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.usersService.findOne(viewer(session), id);
  }

  @Roles(['manager'])
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.usersService.update(viewer(session), id, dto);
  }

  @Roles(['manager'])
  @Delete(':id')
  remove(
    @Session() session: UserSession,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.usersService.remove(viewer(session), id);
  }

  @Roles(['manager'])
  @Post(':id/reset-password')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  resetPassword(
    @Session() session: UserSession,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.usersService.resetPassword(viewer(session), id);
  }
}
