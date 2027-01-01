import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  StreamableFile,
} from '@nestjs/common';
import { Public } from '../common/auth.js';
import { BrandingService } from './branding.service.js';

/** Identité d'une école sur sa page de connexion : nom, couleur, logo et bannière. Jamais ses coordonnées ni sa signature. */
@Public()
@Controller('public/branding')
export class PublicBrandingController {
  constructor(private readonly branding: BrandingService) {}

  @Get(':slug')
  read(@Param('slug') slug: string) {
    return this.branding.forLogin(slug);
  }

  @Get(':slug/:image')
  @Header('Cache-Control', 'public, max-age=300')
  async image(
    @Param('slug') slug: string,
    @Param('image') image: string,
  ): Promise<StreamableFile> {
    if (image !== 'logo' && image !== 'banner') throw new NotFoundException();
    const { type, content } = await this.branding.publicImage(slug, image);
    return new StreamableFile(content, { type });
  }
}
