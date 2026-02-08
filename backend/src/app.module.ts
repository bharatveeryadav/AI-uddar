import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { VoiceGateway } from './ws/voice.gateway';
import { AIOrchestrator } from './ai/ai.orchestrator';
import { WhisperSTT } from './ai/stt.whisper';
import { LLMService } from './ai/llm.service';
import { TTSService } from './ai/tts.service';
import { ConversationVoiceService } from './ai/conversation-voice.service';


import { TransactionService } from './domain/transaction.service';
import { CustomerService } from './domain/customer.service';
import { ShopService } from './domain/shop.service';

import { PostgresService } from './infra/postgres.service';
import { RedisService } from './infra/redis.service';

import { DashboardController } from './dashboard/dashboard.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
  ],
  providers: [
    // 🔥 WebSocket
    VoiceGateway,

    // 🔥 AI pipeline
    AIOrchestrator,
    WhisperSTT,
    LLMService,
    TTSService,
    ConversationVoiceService,

    // 🔥 Domain
    TransactionService,
    CustomerService,
    ShopService,

    // 🔥 Infra
    PostgresService,
    RedisService,
  ],
  controllers: [DashboardController],
})
export class AppModule {}
