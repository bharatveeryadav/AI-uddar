import { Injectable, Logger } from '@nestjs/common';
import OpenAI from 'openai';

export type IntentResult = {
  intent: 'ADD_UDHAAR' | 'PAYMENT' | 'UNKNOWN';
  customerName?: string;
  amount?: number;
  confidence: number;
  clarification?: string; // ✅ NEW (important)
};

@Injectable()
export class LLMService {
  private readonly logger = new Logger(LLMService.name);
  private readonly client: OpenAI;

  constructor() {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY is missing');
    }
    this.client = new OpenAI({ apiKey });
  }

  // ✅ UPDATED SIGNATURE
  async extract(input: {
    text: string;
    lastCustomerId?: string | null;
    shopId?: string | null;
  }): Promise<IntentResult> {
    try {
      const res = await this.client.chat.completions.create({
        model: 'gpt-4o-mini',
        temperature: 0.4,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `
You are an intelligent Indian shop assistant helping track udhaar (credit).

Understand natural Hindi, Hinglish, and English.
Speech may be noisy, mixed-language, or informal.

IMPORTANT THINKING RULES:
- REASON about meaning, do not keyword match
- "not paid", "baaki", "reh gaya" ALWAYS means ADD_UDHAAR
- PAYMENT only when money is clearly received
- If customer or amount is unclear, ask clarification

Return ONLY valid JSON in this format:

{
  "intent": "ADD_UDHAAR | PAYMENT | UNKNOWN",
  "customerName": string | null,
  "amount": number | null,
  "confidence": number,
  "clarification": string | null
}

Examples:

"Ram ne paanch hazaar liye"
→ { "intent":"ADD_UDHAAR","customerName":"Ram","amount":5000,"confidence":0.95 }

"Usne thode paise diye"
→ {
  "intent":"UNKNOWN",
  "confidence":0.6,
  "clarification":"Kaun sa customer aur kitne rupaye?"
}
`
          },
          {
            role: 'user',
            content: `
User said: "${input.text}"
Last customer (if any): ${input.lastCustomerId ?? 'unknown'}
`
          },
        ],
      });

      const content = res.choices[0]?.message?.content;
      if (!content) throw new Error('Empty LLM response');

      const parsed = JSON.parse(content);

      return {
        intent:
          parsed.intent === 'ADD_UDHAAR' ||
          parsed.intent === 'PAYMENT'
            ? parsed.intent
            : 'UNKNOWN',

        customerName:
          typeof parsed.customerName === 'string' &&
          parsed.customerName.trim().length > 0
            ? parsed.customerName.trim()
            : undefined,

        amount:
          typeof parsed.amount === 'number' && parsed.amount > 0
            ? parsed.amount
            : undefined,

        confidence:
          typeof parsed.confidence === 'number'
            ? Math.min(Math.max(parsed.confidence, 0), 1)
            : 0,

        clarification:
          typeof parsed.clarification === 'string'
            ? parsed.clarification
            : undefined,
      };
    } catch (err: any) {
      this.logger.error('LLM extraction failed', err?.message);

      // 🔒 Never break voice flow
      return {
        intent: 'UNKNOWN',
        confidence: 0,
      };
    }
  }
}
