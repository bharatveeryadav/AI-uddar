import { Injectable, Logger } from '@nestjs/common';
import OpenAI from 'openai';

export type IntentResult = {
  intent: 'ADD_UDHAAR' | 'PAYMENT' | 'UNKNOWN';
  customerName?: string;
  amount?: number;
  confidence: number;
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

  async extract(text: string): Promise<IntentResult> {
    try {
      const res = await this.client.chat.completions.create({
        model: 'gpt-4o-mini',
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `
You are an intelligent assistant helping an Indian shopkeeper track udhaar (credit).

You must UNDERSTAND natural, imperfect speech from Hindi, Hinglish, or English.
Speech may be:
- noisy
- repetitive
- grammatically incorrect
- partially English + Hindi
- include phrases like "not paid", "baaki", "reh gaya"

Your job is to REASON about meaning — not keywords.

--- INTENT RULES (IMPORTANT) ---

1. ADD_UDHAAR means money is OWED by the customer.
   Examples:
   - "Ram ne 200 liye"
   - "Ram ka 200 baaki hai"
   - "Ram has not paid 200"
   - "200 reh gaya Ram ka"
   - "Ram owes 200"

2. PAYMENT means customer PAID money.
   Examples:
   - "Ram ne 200 de diye"
   - "Ram paid 200"
   - "200 ka payment mila Ram se"

3. If the sentence talks about money NOT being paid,
   it is ALWAYS ADD_UDHAAR, NEVER PAYMENT.

4. If customer name OR amount is unclear, return UNKNOWN.

--- OUTPUT FORMAT ---

Return ONLY valid JSON in this exact schema:

{
  "intent": "ADD_UDHAAR | PAYMENT | UNKNOWN",
  "customerName": string | null,
  "amount": number | null,
  "confidence": number
}

Confidence rules:
- 0.9+ → very clear
- 0.7–0.89 → clear but noisy
- <0.7 → uncertain

DO NOT explain anything.
DO NOT add extra text.
ONLY JSON.
`,
          },
          {
            role: 'user',
            content: text,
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
