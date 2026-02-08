import { Injectable } from '@nestjs/common';
import { PostgresService } from '../infra/postgres.service';

@Injectable()
export class ShopService {
  constructor(private readonly db: PostgresService) {}

  async getDefaultShopId(): Promise<string> {
    const res = await this.db.pool.query(
      `SELECT id FROM shops ORDER BY created_at LIMIT 1`
    );

    if (!res.rows.length) {
      throw new Error('NO_SHOP_FOUND');
    }

    return res.rows[0].id;
  }
}
