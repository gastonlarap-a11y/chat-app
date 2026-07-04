import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import {
  OpenDmInputSchema,
  type DmChannel,
  type OpenDmInput,
} from '@chat-app/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ChatService } from './chat.service';

@Controller('dms')
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Post()
  openDm(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(OpenDmInputSchema)) input: OpenDmInput,
  ): Promise<DmChannel> {
    return this.chat.openDm(user.userId, input.userId);
  }

  @Get()
  listDms(@CurrentUser() user: AuthUser): Promise<DmChannel[]> {
    return this.chat.listDms(user.userId);
  }
}
