import { Injectable } from '@nestjs/common';
import { PostgresService } from '../infra/postgres.service';
import { randomUUID } from 'crypto';

@Injectable()
export class CustomerService {
  constructor(private readonly db: PostgresService) {}

  async findByName(
    shopId: string,
    name: string
  ): Promise<{ id: string; name: string }> {

    const trimmed = name.trim();

    if (!trimmed) {
      throw new Error('Customer name is empty');
    }

    const existing = await this.db.pool.query(
      `
      SELECT id, name
      FROM customers
      WHERE shop_id = $1
        AND LOWER(name) = LOWER($2)
      LIMIT 1
      `,
      [shopId, trimmed]
    );

    if (existing.rows.length > 0) {
      return existing.rows[0];
    }

    const id = randomUUID();

    const created = await this.db.pool.query(
      `
      INSERT INTO customers (id, shop_id, name)
      VALUES ($1,$2,$3)
      RETURNING id, name
      `,
      [id, shopId, trimmed]
    );

    return created.rows[0];
  }
}
