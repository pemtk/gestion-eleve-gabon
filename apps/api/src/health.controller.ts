import {
  Controller,
  Get,
  Inject,
  ServiceUnavailableException,
} from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Public } from './common/auth.js';
import { DB, type Db } from './db/db.module.js';

/** Santé du serveur pour la supervision : 200 si l'API et sa base répondent, 503 si la base est injoignable. */
@Controller('health')
export class HealthController {
  constructor(@Inject(DB) private readonly db: Db) {}

  @Public()
  @Get()
  async health() {
    try {
      await this.db.execute(sql`select 1`);
    } catch {
      throw new ServiceUnavailableException({
        status: 'down',
        database: 'unreachable',
      });
    }
    return {
      status: 'ok',
      database: 'ok',
      time: new Date().toISOString(),
    };
  }
}
