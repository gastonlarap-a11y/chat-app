import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import type { MessagesPage } from '@chat-app/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { DEFAULT_PAGE_SIZE, MessagesService } from './messages.service';

const PageQuerySchema = z.object({
  cursor: z.string().regex(/^\d+$/, 'cursor must be numeric').optional(),
  limit: z.coerce.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE),
});
type PageQuery = z.infer<typeof PageQuerySchema>;

@Controller('channels')
@UseGuards(JwtAuthGuard)
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Get(':channelId/messages')
  getPage(
    @CurrentUser() user: AuthUser,
    @Param('channelId') channelId: string,
    @Query(new ZodValidationPipe(PageQuerySchema)) query: PageQuery,
  ): Promise<MessagesPage> {
    return this.messages.getPage(
      user.userId,
      channelId,
      query.cursor,
      query.limit,
    );
  }
}
