import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import { CurrentUser, Roles, type AuthUser } from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { termResults } from '../term-results.js';
import { ParentChildrenService } from './parent-children.service.js';

/** Notes et moyennes d'un enfant rattaché, matière par matière : ce que l'élève voit lui-même. */
@Roles('parent')
@Controller('me/parent/children')
export class ParentResultsController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly family: ParentChildrenService,
  ) {}

  @Get(':id/results')
  async results(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('trimester') trimester?: string,
  ) {
    const { s, className } = await this.family.kid(user.sub, id);
    return {
      kid: { id: s.id, name: s.firstName, className },
      ...(await termResults(this.db, s.schoolId, s.id, trimester)),
    };
  }
}
