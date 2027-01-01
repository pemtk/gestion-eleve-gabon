import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  LICENSE_MODULES,
  licenseNotice,
  moduleOfPermission,
  type LicenseModule,
} from '@sge/shared';
import { requiredPermissions } from '../school/access/school-access.js';
import { LicenseService } from './license.service.js';

const EXEMPT = 'withoutLicense';
const MODULE = 'licensedModule';

/** Action possible sans licence valable : se connecter, installer une licence, remettre un code d'accès. */
export const WithoutLicense = () => SetMetadata(EXEMPT, true);
/** Module d'une route qui n'est pas protégée par un droit de l'école (« Mon dossier »). */
export const LicensedModule = (module: LicenseModule) =>
  SetMetadata(MODULE, module);

const READING = ['GET', 'HEAD', 'OPTIONS'];

/**
 * Édition locale : sans licence valable, l'installation reste lisible mais rien ne s'enregistre ; un module non compris se lit
 * (les anciens bulletins restent accessibles) sans pouvoir servir. Sans effet sur la plateforme hébergée.
 */
@Injectable()
export class LicenseGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly licenses: LicenseService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (!this.licenses.local) return true;
    if (READING.includes(ctx.switchToHttp().getRequest().method)) return true;
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(EXEMPT, targets)) return true;

    const { license, state } = await this.licenses.read();
    if (!license || !state.writable)
      throw new ForbiddenException({
        code: 'LICENSE_READ_ONLY',
        message: licenseNotice(state, license, false),
      });
    const missing = this.modulesOf(targets).filter(
      (module) => module && !license.modules.includes(module),
    );
    if (missing.length && missing.length === this.modulesOf(targets).length)
      throw new ForbiddenException({
        code: 'LICENSE_MODULE',
        message: `Le module « ${LICENSE_MODULES[missing[0]!]} » n’est pas compris dans la licence.`,
      });
    return true;
  }

  /** Modules des droits qui ouvrent la route : il suffit que l'un d'eux soit compris (null = toujours compris). */
  private modulesOf(
    targets: Parameters<Reflector['getAllAndOverride']>[1],
  ): (LicenseModule | null)[] {
    const module = this.reflector.getAllAndOverride<LicenseModule | undefined>(
      MODULE,
      targets,
    );
    if (module) return [module];
    return requiredPermissions(this.reflector, targets).map(moduleOfPermission);
  }
}
