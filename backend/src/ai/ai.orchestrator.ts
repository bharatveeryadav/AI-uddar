import { Injectable, Logger } from '@nestjs/common';
import { WhisperSTT } from './stt.whisper';
import { LLMService } from './llm.service';
import { TTSService } from './tts.service';
import { TransactionService } from '../domain/transaction.service';
import { CustomerService } from '../domain/customer.service';
import { RedisService } from '../infra/redis.service';
import { ShopService } from '../domain/shop.service';
import { ConversationVoiceService } from './conversation-voice.service';
import { generateSilence } from './audio-utils';

export type IntentResult = {
  intent: 'ADD_UDHAAR' | 'PAYMENT' | 'UNKNOWN';
  customerName?: string;
  amount?: number;
  confidence: number;
  clarification?: string; // ✅ FIX: allow LLM to ask questions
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
        context = { shopId, last_customer_id: null };
        await this.redis.set(sessionId, context);
      }

      // 1️⃣ STT
      const text = await this.stt.transcribe(audio);
      this.logger.log(`🎤 USER SAID (STT): "${text}"`);

      if (!text.trim()) {
        return this.tts.speak('Samajh nahi aaya, phir se boliye');
      }

      // 2️⃣ LLM — GPT-FIRST (NOT HARD-CODED)
      const intent: IntentResult = await this.llm.extract({
        text,
        lastCustomerId: context.last_customer_id,
        shopId: context.shopId,
      }); // ✅ FIX: pass context

      this.logger.log(`🧠 LLM INTENT: ${JSON.stringify(intent)}`);

      // 3️⃣ HUMAN-LIKE UNKNOWN HANDLING
      if (intent.intent === 'UNKNOWN') {
        return this.tts.speak(
          intent.clarification ??
            'Kaun sa customer aur kitne rupaye? Thoda clear boliye',
        );
      }

      // 4️⃣ Missing partial info → ask smartly
      if (!intent.customerName || !intent.amount) {
        return this.tts.speak(
          intent.clarification ??
            'Customer ka naam aur amount dono boliye',
        );
      }

      // 5️⃣ Resolve customer
      const customer = await this.customers.findByName(
        context.shopId,
        intent.customerName,
      );

      // 6️⃣ Write DB
      await this.tx.record(
        context.shopId,
        customer.id,
        intent.amount,
        intent.intent === 'ADD_UDHAAR' ? 'DEBIT' : 'CREDIT',
        idempotencyKey,
      );

      // 7️⃣ Update context
      await this.redis.set(sessionId, {
        ...context,
        last_customer_id: customer.id,
      });

      // 8️⃣ GPT-STYLE VOICE RESPONSE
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
