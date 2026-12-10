import { Body, Controller, Delete, Post } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Roles, type AuthUser } from '../common/auth.js';
import { PushService } from './push.service.js';

const tokenSchema = z.object({
  token: z.string().min(1),
  platform: z.string().min(1).default('unknown'),
});
const removeSchema = z.object({ token: z.string().min(1) });

/** Enregistrement du jeton Expo Push de l'appareil (à la connexion) et retrait (à la déconnexion). */
@Roles('eleve', 'parent', 'enseignant')
@Controller('me/push-token')
export class PushTokensController {
  constructor(private readonly push: PushService) {}

  @Post()
  register(
    @CurrentUser() user: AuthUser,
    @Body({ schema: tokenSchema }) body: z.infer<typeof tokenSchema>,
  ) {
    return this.push.register(user.sub, body.token, body.platform);
  }

  @Delete()
  unregister(
    @CurrentUser() user: AuthUser,
    @Body({ schema: removeSchema }) body: z.infer<typeof removeSchema>,
  ) {
    return this.push.unregister(user.sub, body.token);
  }
}
