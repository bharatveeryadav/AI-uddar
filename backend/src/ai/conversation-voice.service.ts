import { Injectable } from '@nestjs/common';
import OpenAI from 'openai';

@Injectable()
export class ConversationVoiceService {
  private client = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY!,
  });

  async generateSpeechPlan(input: {
    intent: 'ADD_UDHAAR' | 'PAYMENT';
    customerName: string;
    amount: number;
    language?: 'hindi' | 'hinglish'; // 👈 control flag
  }): Promise<{
    segments: { text: string; pauseMs?: number }[];
  }> {
    const language = input.language ?? 'hinglish';

    const res = await this.client.chat.completions.create({
      model: 'gpt-4o-mini',
      temperature: 0.6, // 👈 slower, more controlled
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
content: `
You are a human-like Indian shop assistant.

STRICT RULES (DO NOT BREAK):

LANGUAGE:
- Speak ONLY in Hinglish (Hindi words in English letters)
- Do NOT use pure English
- Do NOT use Devanagari

ANTI-REPETITION:
- NEVER repeat the same confirmation word in consecutive responses
- DO NOT always start with "theek hai"
- Rotate between different confirmation styles

CONFIRMATION VARIETY (USE ONE EACH TIME):
- "Samajh gaya"
- "Note kar liya"
- "Ho gaya"
- "Achha"
- "Theek hai" (use rarely)
- "Done"
- "Update kar diya"

SPEAKING STYLE:
- Sound calm and human
- Speak in short phrases
- Add natural pauses
- Do not rush

FORMAT:
Return ONLY valid JSON:
{
  "segments": [
    { "text": string, "pauseMs": number }
  ]
}

GOOD EXAMPLES:
- "Samajh gaya… Raju ka payment note kar liya."
- "Achha… Nitin ke 50 rupaye clear ho gaye."
- "Done… payment update kar diya."
`

        },
        {
          role: 'user',
          content: `
Language: ${language}
Action: ${input.intent}
Customer: ${input.customerName}
Amount: ${input.amount}
`,
        },
      ],
    });

    return JSON.parse(res.choices[0].message.content!);
  }
}
