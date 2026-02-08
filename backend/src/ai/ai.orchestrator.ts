import { Injectable, Logger } from '@nestjs/common';
import { WhisperSTT } from './stt.whisper';
import { LLMService } from './llm.service';
import { TTSService } from './tts.service';
import { TransactionService } from '../domain/transaction.service';
import { CustomerService } from '../domain/customer.service';
import { RedisService } from '../infra/redis.service';
import { PostgresService } from '../infra/postgres.service';
import { ShopService } from '../domain/shop.service';
import { ConversationVoiceService } from './conversation-voice.service';
import { generateSilence } from './audio-utils';


export type IntentResult = {
  intent: 'ADD_UDHAAR' | 'PAYMENT' | 'UNKNOWN';
  customerName?: string;
  amount?: number;
  confidence: number;
};

@Injectable()
export class AIOrchestrator {
  private readonly logger = new Logger(AIOrchestrator.name);

  constructor(
    private readonly stt: WhisperSTT,
    private readonly llm: LLMService,
    private readonly tts: TTSService,
    private readonly tx: TransactionService,
    private readonly customers: CustomerService,
    private readonly redis: RedisService,
    private readonly shopService: ShopService,
    private readonly voiceBrain: ConversationVoiceService,
  ) {}

  async handle(
    sessionId: string,
    audio: Buffer,
    idempotencyKey: string,
  ): Promise<Buffer> {
    try {
      this.logger.log('🧠 STEP 0: handle() entered');

      let context = await this.redis.get(sessionId);

      if (!context) {
        const shopId = await this.shopService.getDefaultShopId();
        context = {
          shopId,
          last_customer_id: null,
        };
        await this.redis.set(sessionId, context);
      }

      // 1️⃣ Speech → Text (STT)
      const text = await this.stt.transcribe(audio);
      this.logger.log(`🎤 USER SAID (STT): "${text}"`);


      if (!text.trim()) {
        return this.tts.speak('Samajh nahi aaya, phir se boliye');
      }

      // 2️⃣ Call LLM to dynamically extract intent
      let intent: IntentResult | null = await this.llm.extract(text);

      this.logger.log(
  `🧠 LLM INTENT: ${JSON.stringify(intent)}`
);


      // 3️⃣ Validation gate (ensure valid intent + amount)
      if (
        intent.intent === 'UNKNOWN' ||
        !intent.customerName ||
        !intent.amount
      ) {
        const unclear = [
  'Thoda clear bolenge kya?',
  'Samajh nahi aaya, ek baar phir boliye.',
  'Aawaz thodi clear nahi thi.',
];

return this.tts.speak(
  unclear[Math.floor(Math.random() * unclear.length)],
);

      }

      // 4️⃣ Resolve customer
      const customer = await this.customers.findByName(
        context.shopId,
        intent.customerName,
      );

      // 5️⃣ Write transaction to DB
      await this.tx.record(
        context.shopId,
        customer.id,
        intent.amount,
        intent.intent === 'ADD_UDHAAR' ? 'DEBIT' : 'CREDIT',
        idempotencyKey,
      );

      // 6️⃣ Update Redis context
      await this.redis.set(sessionId, {
        ...context,
        last_customer_id: customer.id,
      });

      const plan = await this.voiceBrain.generateSpeechPlan({
  intent: intent.intent,
  customerName: intent.customerName,
  amount: intent.amount,
});

const audioChunks: Buffer[] = [];

for (const seg of plan.segments) {
  audioChunks.push(await this.tts.speak(seg.text));

  if (seg.pauseMs) {
    audioChunks.push(generateSilence(seg.pauseMs));
  }
}

return Buffer.concat(audioChunks);


    } catch (err: unknown) {
      if (err instanceof Error) {
        this.logger.error('❌ AI pipeline failed', err.message, err.stack);
      } else {
        this.logger.error('❌ AI pipeline failed', String(err));
      }
      return this.tts.speak('Kuch galat ho gaya');
    }
  }
}
