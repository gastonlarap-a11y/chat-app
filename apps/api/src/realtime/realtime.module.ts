import { Module } from '@nestjs/common';
import { ChatModule } from '../chat/chat.module';
import { MessagesModule } from '../messages/messages.module';
import { PresenceModule } from '../presence/presence.module';
import { RealtimeGateway } from './realtime.gateway';

@Module({
  imports: [ChatModule, MessagesModule, PresenceModule],
  providers: [RealtimeGateway],
})
export class RealtimeModule {}
