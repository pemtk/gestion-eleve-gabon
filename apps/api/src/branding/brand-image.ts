import { BadRequestException } from '@nestjs/common';
import { createPdf } from '../payroll/pdf/pdf-kit.js';

const MAX_SIDE = 4000;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

/**
 * Vérifie qu'une image pourra être dessinée sur les documents, au moment où l'école l'enregistre plutôt que le jour de la paie.
 * Les PNG entrelacés et les dimensions démesurées sont refusés avant tout décodage.
 */
export function assertDrawable(body: Buffer): void {
  try {
    if (body.subarray(0, 4).equals(PNG)) {
      const interlaced = body[28] !== 0;
      const side = Math.max(body.readUInt32BE(16), body.readUInt32BE(20));
      if (interlaced || side > MAX_SIDE) throw new Error('PNG non géré');
    } else {
      // `openImage` lit les dimensions sans rien dessiner ; il manque aux types de pdfkit.
      const pdf = createPdf('', '') as unknown as {
        openImage(body: Buffer): { width: number; height: number };
      };
      const image = pdf.openImage(body);
      if (!(Math.max(image.width, image.height) <= MAX_SIDE))
        throw new Error('JPEG non géré');
    }
  } catch {
    throw new BadRequestException(
      `Image illisible : utilisez un JPEG ou un PNG simple, de ${MAX_SIDE} pixels de côté au maximum.`,
    );
  }
}
