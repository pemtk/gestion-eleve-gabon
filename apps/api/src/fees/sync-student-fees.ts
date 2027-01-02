import { sql } from 'drizzle-orm';
import type { Executor } from '../accounts/accounts.service.js';

/**
 * Met à jour ce que chaque élève doit pour l'année en cours : les tarifs de sa classe, ni plus ni moins.
 * Un élève parti garde les frais dont la date limite précédait son départ. Les années passées ne bougent plus.
 */
export async function syncStudentFees(
  db: Executor,
  schoolId: string,
): Promise<void> {
  const applicable = sql`
    f.school_id = ${schoolId}
    and f.year = (select label from school_years where school_id = ${schoolId} and active)
    and (not exists (select 1 from fee_classes c where c.fee_id = f.id)
      or exists (select 1 from fee_classes c where c.fee_id = f.id and c.class_id = s.class_id))`;
  await db.execute(sql`
    insert into student_fees (school_id, student_id, fee_id)
    select s.school_id, s.id, f.id
    from students s join fees f on f.school_id = s.school_id
    where s.school_id = ${schoolId} and s.class_id is not null and ${applicable}
    on conflict do nothing`);
  await db.execute(sql`
    delete from student_fees sf
    using students s, fees f
    where sf.school_id = ${schoolId} and s.id = sf.student_id and f.id = sf.fee_id
      and f.year = (select label from school_years where school_id = ${schoolId} and active)
      and case when s.class_id is null then f.due_on > s.left_on
        else not (${applicable}) end`);
}
