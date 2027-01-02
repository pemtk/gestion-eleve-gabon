import { DEPARTURE_REASONS, todayIso } from '@sge/shared';
import { DialogForm, Field, Input, Select } from '~/components/ui';
import type { ClassRow, StudentRow } from '~/lib/types';
import { ClassField, StudentFields } from './StudentFields';

/** Corriger la fiche d'un élève, le changer de classe ou enregistrer son départ. */
export function StudentMoves({ student, classes }: { student: StudentRow; classes: ClassRow[] }) {
  const name = `${student.firstName} ${student.lastName}`;
  return (
    <div className="flex flex-wrap gap-2">
      <DialogForm
        label="Modifier ou transférer"
        icon="pencil"
        className="flex-1 !text-[14px]"
        title={name}
        submit="Enregistrer"
        fields={{ intent: 'updateStudent', id: student.id }}
      >
        <StudentFields classes={classes} student={student} />
      </DialogForm>
      <DialogForm
        label="Enregistrer un départ"
        icon="log-out"
        className="flex-1 !text-[14px]"
        title={`Départ de ${name}`}
        submit="Enregistrer le départ"
        fields={{ intent: 'leaveStudent', id: student.id }}
      >
        <p className="text-[13.5px] text-neutral-700">
          Son compte est fermé et ses parents ne le voient plus. Ses notes et ses absences sont
          conservées, et il peut être réinscrit plus tard.
        </p>
        <Field label="Date du départ">
          <Input
            name="leftOn"
            type="date"
            defaultValue={todayIso()}
            max={todayIso()}
            className="tnum"
            required
          />
        </Field>
        <Field label="Motif">
          <Select name="reason">
            {DEPARTURE_REASONS.map((reason) => (
              <option key={reason}>{reason}</option>
            ))}
          </Select>
        </Field>
      </DialogForm>
    </div>
  );
}

/** Réinscrire un élève parti, dans la classe choisie. */
export function StudentReturn({ student, classes }: { student: StudentRow; classes: ClassRow[] }) {
  return (
    <DialogForm
      label="Réinscrire"
      icon="user-plus"
      title={`Réinscrire ${student.firstName} ${student.lastName}`}
      submit="Réinscrire"
      fields={{ intent: 'returnStudent', id: student.id }}
    >
      <ClassField classes={classes} />
    </DialogForm>
  );
}
