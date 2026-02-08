import { Injectable, Logger } from '@nestjs/common';
import { Pool, PoolClient } from 'pg';

@Injectable()
export class PostgresService {
  private readonly logger = new Logger(PostgresService.name);
  public readonly pool: Pool;

  constructor() {
    const dbUrl = process.env.DB_URL;

    if (!dbUrl) {
      throw new Error('DB_URL is missing in environment variables');
    }

    this.pool = new Pool({
      connectionString: dbUrl,
      max: 10,                 // connection pool size
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });

    this.pool.on('connect', () => {
      this.logger.log('Postgres client connected');
    });

    this.pool.on('error', (err) => {
      this.logger.error('Postgres pool error', err.message);
    });
  }

  /**
   * Run a function inside a DB transaction.
   * Supports returning a value (generic).
   */
  async transaction<T>(
    fn: (client: PoolClient) => Promise<T>
  ): Promise<T> {
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');

      const result = await fn(client);

      await client.query('COMMIT');
      return result;

    } catch (err) {
      await client.query('ROLLBACK');
      throw err;

    } finally {
      client.release();
    }
  }
}
