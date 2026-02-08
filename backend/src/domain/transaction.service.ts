import { Injectable } from '@nestjs/common';
import { DbWriteError } from '../infra/error.types';
import { PostgresService } from '../infra/postgres.service';

@Injectable()
export class TransactionService {
  constructor(private readonly db: PostgresService) {}

  async record(
    shopId: string,
    customerId: string,
    amount: number,
    direction: 'DEBIT' | 'CREDIT',
    key: string
  ) {
    try {
      await this.db.transaction(async (c) => {
        // 1️⃣ Idempotency check
        const exists = await c.query(
          'SELECT 1 FROM transactions WHERE idempotency_key = $1',
          [key]
        );
        if (exists.rowCount) return;

        // 2️⃣ Insert transaction (source of truth)
        await c.query(
          `
          INSERT INTO transactions
            (id, shop_id, customer_id, amount, direction, idempotency_key)
          VALUES
            (gen_random_uuid(), $1, $2, $3, $4, $5)
          `,
          [shopId, customerId, amount, direction, key]
        );

        // 3️⃣ Upsert ledger (FAST READ TABLE) — FIXED WITH CASTS
        await c.query(
          `
          INSERT INTO ledgers (
            customer_id,
            shop_id,
            current_balance,
            last_transaction_at
          )
          VALUES (
            $1,
            $2,
            CASE
              WHEN $3 = 'DEBIT' THEN $4::numeric
              ELSE -($4::numeric)
            END,
            now()
          )
          ON CONFLICT (customer_id)
          DO UPDATE SET
            current_balance =
              ledgers.current_balance +
              CASE
                WHEN $3 = 'DEBIT' THEN $4::numeric
                ELSE -($4::numeric)
              END,
            last_transaction_at = now()
          `,
          [customerId, shopId, direction, amount]
        );
      });
    } catch (err) {
      console.error('[TransactionService]', err);
      throw new DbWriteError();
    }
  }
}
