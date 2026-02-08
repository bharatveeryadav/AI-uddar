import { Injectable } from '@nestjs/common';
import { PostgresService } from '../infra/postgres.service';

@Injectable()
export class LedgerService {
  constructor(private readonly db: PostgresService) {}

  /**
   * Get current balance for a customer.
   * Always read from ledger table (never recalculate).
   */
  async getBalance(customerId: string): Promise<number> {
    const result = await this.db.pool.query(
      `
      SELECT current_balance
      FROM ledgers
      WHERE customer_id = $1
      LIMIT 1
      `,
      [customerId],
    );

    if (result.rows.length === 0) {
      return 0;
    }

    return Number(result.rows[0].current_balance);
  }
}
