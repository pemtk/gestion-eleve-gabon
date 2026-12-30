import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../../audit/audit.service.js';
import type { AuthUser } from '../../common/auth.js';
import {
  LIMITS,
  RateLimiter,
  TooManyRequestsException,
} from '../../common/rate-limiter.js';
import { DB, type Db } from '../../db/db.module.js';
import {
  classes,
  linkRequests,
  studentParents,
  students,
} from '../../db/schema.js';

const MAX_PARENTS = 2;

/** Rattachement d'un parent à un élève par code d'invitation (§5.1) : essais limités, chaque rattachement tracé pour l'école. */
@Injectable()
export class ParentLinkService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly limiter: RateLimiter,
    private readonly audit: AuditService,
  ) {}

  async link(user: AuthUser, code: string, relation: string, ip?: string) {
    await this.countAttempt(user, ip);
    const [row] = await this.db
      .select({ s: students, className: classes.name })
      .from(students)
      .innerJoin(classes, eq(classes.id, students.classId))
      .where(eq(students.code, code));
    if (!row) {
      if (ip) await this.limiter.hit(`link:ip:${ip}`, LIMITS.linkCodeIp);
      throw new NotFoundException({
        code: 'link_code_invalid',
        message:
          'Ce code ne correspond à aucun élève. Vérifiez la fiche remise par l’école.',
      });
    }
    const child = {
      name: `${row.s.firstName} ${row.s.lastName}`,
      className: row.className,
    };
    const existing = await this.db
      .select()
      .from(studentParents)
      .where(eq(studentParents.studentId, row.s.id));
    if (existing.some((p) => p.parentUserId === user.sub))
      throw new ConflictException({
        code: 'already_linked',
        message: 'Cet enfant est déjà rattaché à votre compte.',
        child,
      });
    const reason =
      row.s.codeExpiresAt.getTime() < Date.now()
        ? 'Code expiré'
        : existing.length >= MAX_PARENTS
          ? 'Code déjà utilisé deux fois'
          : null;
    if (reason) {
      await this.askSchool(user, row.s, child.name, relation, reason);
      return {
        status: 'pending' as const,
        child,
        note: `${reason} : l’école doit confirmer le lien avant que vous puissiez suivre cet enfant.`,
      };
    }
    await this.db.insert(studentParents).values({
      studentId: row.s.id,
      name: user.name,
      relation,
      parentUserId: user.sub,
    });
    await this.audit.record({
      action: 'student.parent.link',
      resourceType: 'student',
      resourceId: row.s.id,
      userId: user.sub,
      schoolId: row.s.schoolId,
      ip,
    });
    return {
      status: 'active' as const,
      child,
      note: 'Le rattachement est actif.',
    };
  }

  /** L'essai est compté avant la recherche du code : des requêtes lancées en même temps ne contournent pas la limite. */
  private async countAttempt(user: AuthUser, ip?: string) {
    const key = `link:user:${user.sub}`;
    await this.limiter.check(key, ...(ip ? [`link:ip:${ip}`] : []));
    const limit = LIMITS.linkCodeUser;
    const { count } = await this.limiter.hit(key, limit);
    if (count === limit.max)
      await this.audit.record({
        action: 'student.parent.link.locked',
        resourceType: 'student',
        outcome: 'refuse',
        userId: user.sub,
        ip,
      });
    if (count > limit.max)
      throw new TooManyRequestsException(limit.blockMs / 1000);
  }

  /** Demande soumise à l'école ; une demande déjà en attente n'est pas créée deux fois. */
  private async askSchool(
    user: AuthUser,
    student: typeof students.$inferSelect,
    child: string,
    relation: string,
    meta: string,
  ) {
    const [waiting] = await this.db
      .select({ id: linkRequests.id })
      .from(linkRequests)
      .where(
        and(
          eq(linkRequests.studentId, student.id),
          eq(linkRequests.parentUserId, user.sub),
          isNull(linkRequests.decision),
        ),
      );
    if (waiting) return;
    await this.db.insert(linkRequests).values({
      id: randomUUID(),
      schoolId: student.schoolId,
      parent: user.name,
      relation,
      child,
      studentId: student.id,
      parentUserId: user.sub,
      meta,
    });
  }
}
