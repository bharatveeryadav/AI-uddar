import {
  WebSocketGateway,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Socket } from 'socket.io';
import { AIOrchestrator } from '../ai/ai.orchestrator';

@WebSocketGateway({ cors: true })
export class VoiceGateway {
  constructor(private readonly ai: AIOrchestrator) {}

  @SubscribeMessage('audio')
  async onAudio(
    @MessageBody()
    payload: { audio: number[]; idempotencyKey: string },
    @ConnectedSocket() client: Socket,
  ) {
    console.log('🎤 AUDIO EVENT RECEIVED');

    const buffer = Buffer.from(payload.audio);

    // ✅ GET TTS AUDIO BACK
    const responseAudio = await this.ai.handle(
      client.id,
      buffer,
      payload.idempotencyKey,
    );

    // ✅ SEND AUDIO BACK TO CLIENT
    client.emit('audio-response', {
      audio: Array.from(responseAudio),
    });
  }
}
