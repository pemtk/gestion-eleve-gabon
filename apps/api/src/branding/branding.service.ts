import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { accentPalettes } from '@sge/design-tokens';
import {
  BRAND_IMAGES,
  brandingSchema,
  type AppBranding,
  type BrandImage,
  type BrandPalette,
  type PublicBranding,
  type SchoolBranding,
} from '@sge/shared';
import { eq } from 'drizzle-orm';
import type { AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { isUniqueViolation } from '../db/errors.js';
import { files, organizations, schoolBranding } from '../db/schema.js';
import { FilesService } from '../files/files.service.js';
import { assertDrawable } from './brand-image.js';
import { plainBrand, type DocumentBrand } from './document-brand.js';

/** Identité de l'école : réglage par la direction, puis lecture par l'interface, la connexion et les documents. */
@Injectable()
export class BrandingService {
  private readonly logger = new Logger('Identité des écoles');
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly files: FilesService,
  ) {}

  async read(schoolId: string): Promise<SchoolBranding> {
    const { row } = await this.load(schoolId);
    if (!row) return brandingSchema.parse({});
    const { schoolId: _school, slug, palette, ...rest } = row;
    return { ...rest, slug: slug ?? '', palette: palette as BrandPalette };
  }

  async save(user: AuthUser, schoolId: string, input: SchoolBranding) {
    const before = await this.read(schoolId);
    const added = BRAND_IMAGES.filter(
      (image) => input[image] && input[image] !== before[image],
    );
    for (const image of added)
      assertDrawable(await this.pending(user, input[image]!));
    const values = { ...input, slug: input.slug || null };
    try {
      await this.db.transaction(async (tx) => {
        for (const image of added)
          await this.files.attach(
            tx,
            user,
            input[image]!,
            'branding',
            `branding-${image}`,
            schoolId,
            schoolId,
          );
        await tx
          .insert(schoolBranding)
          .values({ ...values, schoolId })
          .onConflictDoUpdate({ target: schoolBranding.schoolId, set: values });
      });
    } catch (e) {
      if (isUniqueViolation(e))
        throw new ConflictException(
          'Cette adresse de connexion est déjà prise par une autre école.',
        );
      throw e;
    }
    for (const image of BRAND_IMAGES) {
      const old = before[image];
      if (old && old !== input[image]) await this.files.remove(old);
    }
  }

  /** Identité affichée dans l'espace d'une personne rattachée à cette école. */
  async forApp(schoolId: string): Promise<AppBranding> {
    const { name, row } = await this.load(schoolId);
    return {
      name: row?.officialName || name,
      palette: (row?.palette ?? 'dore') as BrandPalette,
      logo: row?.logo ?? null,
    };
  }

  /** Identité publique, seulement pour une école qui a choisi son adresse de connexion. */
  async forLogin(slug: string): Promise<PublicBranding> {
    const row = await this.bySlug(slug);
    const app = await this.forApp(row.schoolId);
    return { ...app, slug: row.slug!, banner: row.banner };
  }

  async publicImage(slug: string, image: Exclude<BrandImage, 'signature'>) {
    const body = await this.image((await this.bySlug(slug))[image]);
    if (!body) throw new NotFoundException('Image introuvable.');
    return body;
  }

  async forDocuments(schoolId: string): Promise<DocumentBrand> {
    const { name, row } = await this.load(schoolId);
    if (!row) return plainBrand(name);
    const [logo, signature] = await Promise.all([
      this.image(row.logo),
      this.image(row.signature),
    ]);
    const joined = (...parts: string[]) => parts.filter(Boolean).join(' · ');
    return {
      name: row.officialName || name,
      lines: [
        joined(row.address, row.city),
        joined(row.phone, row.email, row.website),
        row.taxId,
      ].filter(Boolean),
      palette: accentPalettes[row.palette as BrandPalette],
      logo: logo?.content ?? null,
      signature: signature?.content ?? null,
      signatory: row.signatoryName,
      signatoryTitle: row.signatoryTitle,
      footer: row.footer,
    };
  }

  /** Une image perdue n'empêche pas d'imprimer un bulletin : il sort sans elle. */
  private async image(id: string | null) {
    if (!id) return null;
    const [file] = await this.db.select().from(files).where(eq(files.id, id));
    if (!file) return null;
    try {
      const content = await this.files.content(file);
      return { type: file.contentType, content };
    } catch (e) {
      this.logger.warn(`Image ${id} illisible : ${String(e)}`);
      return null;
    }
  }

  /** Fichier tout juste envoyé par cette personne (`attach` vérifie ensuite son usage). */
  private async pending(user: AuthUser, id: string): Promise<Buffer> {
    return this.files.content(await this.files.find(user, id));
  }

  private async load(schoolId: string) {
    const [found] = await this.db
      .select({ name: organizations.name, row: schoolBranding })
      .from(organizations)
      .leftJoin(schoolBranding, eq(schoolBranding.schoolId, organizations.id))
      .where(eq(organizations.id, schoolId));
    if (!found) throw new NotFoundException('Établissement introuvable.');
    return found;
  }

  private async bySlug(slug: string) {
    const [row] = await this.db
      .select()
      .from(schoolBranding)
      .where(eq(schoolBranding.slug, slug.toLowerCase()));
    if (!row) throw new NotFoundException('École introuvable.');
    return row;
  }
}
