import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import {
  CreateChannelInputSchema,
  CreateServerInputSchema,
  JoinServerInputSchema,
  type Channel,
  type CreateChannelInput,
  type CreateServerInput,
  type JoinServerInput,
  type Member,
  type Server,
} from '@chat-app/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ServersService } from './servers.service';

@Controller('servers')
@UseGuards(JwtAuthGuard)
export class ServersController {
  constructor(private readonly servers: ServersService) {}

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(CreateServerInputSchema))
    input: CreateServerInput,
  ): Promise<Server> {
    return this.servers.create(user.userId, input.name);
  }

  @Get()
  listMine(@CurrentUser() user: AuthUser): Promise<Server[]> {
    return this.servers.listMine(user.userId);
  }

  @Post('join')
  join(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(JoinServerInputSchema)) input: JoinServerInput,
  ): Promise<Server> {
    return this.servers.join(user.userId, input.inviteCode);
  }

  @Get(':serverId/members')
  getMembers(
    @CurrentUser() user: AuthUser,
    @Param('serverId') serverId: string,
  ): Promise<Member[]> {
    return this.servers.getMembers(user.userId, serverId);
  }

  @Get(':serverId/channels')
  getChannels(
    @CurrentUser() user: AuthUser,
    @Param('serverId') serverId: string,
  ): Promise<Channel[]> {
    return this.servers.getChannels(user.userId, serverId);
  }

  @Post(':serverId/channels')
  createChannel(
    @CurrentUser() user: AuthUser,
    @Param('serverId') serverId: string,
    @Body(new ZodValidationPipe(CreateChannelInputSchema))
    input: CreateChannelInput,
  ): Promise<Channel> {
    return this.servers.createChannel(user.userId, serverId, input.name);
  }
}
