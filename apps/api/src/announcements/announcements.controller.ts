import { Controller, Get } from '@nestjs/common';
import { CurrentUser, Roles, type AuthUser } from '../common/auth.js';
import { AnnouncementsService } from './announcements.service.js';

/** Annonces reçues par un élève, un parent ou un enseignant. */
@Roles('eleve', 'parent', 'enseignant')
@Controller('me/announcements')
export class AnnouncementsController {
  constructor(private readonly announcements: AnnouncementsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.announcements.forReader(user);
  }
}
