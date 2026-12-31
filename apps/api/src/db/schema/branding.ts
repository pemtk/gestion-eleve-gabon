import { pgTable, text } from 'drizzle-orm/pg-core';
import { files } from './accounts.js';
import { organizations } from './platform.js';

/* ============================== Identité de l'école ============================== */
const optional = (name: string) => text(name).notNull().default('');
const image = (name: string) => text(name).references(() => files.id);

/** Nom, coordonnées, couleur et images d'une école. Sans ligne ici, l'école garde l'apparence de Scovia. */
export const schoolBranding = pgTable('school_branding', {
  schoolId: text('school_id')
    .primaryKey()
    .references(() => organizations.id, { onDelete: 'cascade' }),
  officialName: optional('official_name'),
  address: optional('address'),
  city: optional('city'),
  phone: optional('phone'),
  email: optional('email'),
  website: optional('website'),
  taxId: optional('tax_id'),
  signatoryName: optional('signatory_name'),
  signatoryTitle: optional('signatory_title'),
  footer: optional('footer'),
  palette: text('palette').notNull().default('dore'),
  /** Adresse de connexion propre à l'école ; null = aucune. */
  slug: text('slug').unique(),
  logo: image('logo_file_id'),
  banner: image('banner_file_id'),
  signature: image('signature_file_id'),
});
