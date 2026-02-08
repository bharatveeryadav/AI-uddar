import {
  Controller,
  Get,
  Query,
  InternalServerErrorException,
} from '@nestjs/common';
import { PostgresService } from '../infra/postgres.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly db: PostgresService) {}

  // ✅ Health check
  @Get('health')
  health() {
    return { status: 'ok' };
  }

  // ✅ Customers + balances (safe, paginated)
  @Get('customers')
  async customers(
    @Query('shopId') shopId: string,
    @Query('limit') limit = '50',
    @Query('offset') offset = '0',
  ) {
    if (!shopId) {
      return [];
    }

    try {
      const result = await this.db.pool.query(
        `
        SELECT 
          c.id,
          c.name,
          COALESCE(l.current_balance, 0) AS current_balance
        FROM customers c
        LEFT JOIN ledgers l
          ON c.id = l.customer_id
        WHERE c.shop_id = $1
        ORDER BY c.name ASC, c.id ASC
        LIMIT $2 OFFSET $3
        `,
        [shopId, Number(limit), Number(offset)],
      );

      return result.rows;
    } catch (err) {
      console.error('[DashboardController]', err);
      throw new InternalServerErrorException(
        'Failed to load dashboard data',
      );
    }
  }
}
