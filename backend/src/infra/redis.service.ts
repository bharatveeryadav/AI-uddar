import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { createClient, RedisClientType } from 'redis';

@Injectable()
export class RedisService implements OnModuleInit {
  private readonly logger = new Logger(RedisService.name);
  private client: RedisClientType;

  constructor() {
    const url = process.env.REDIS_URL ?? 'redis://redis:6379';

    this.client = createClient({ url });

    this.client.on('error', (err) => {
      this.logger.error('Redis error', err.message);
    });
  }

  async onModuleInit() {
    try {
      await this.client.connect();
      this.logger.log('Redis connected');
    } catch (err: any) {
      this.logger.error('Redis connection failed', err.message);
    }
  }

  async get<T = any>(sessionId: string): Promise<T | null> {
    const data = await this.client.get(`context:${sessionId}`);
    return data ? JSON.parse(data) : null;
  }

  async set(sessionId: string, value: any): Promise<void> {
    await this.client.setEx(
      `context:${sessionId}`,
      600, // 10 minutes
      JSON.stringify(value),
    );
  }
}
