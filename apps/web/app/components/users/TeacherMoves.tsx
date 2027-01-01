import { todayIso } from '@sge/shared';
import { Icon } from '~/components/icon';
import { DialogForm, Field, Input } from '~/components/ui';
import type { TeacherRow } from '~/lib/types';

/** Corriger le nom ou le numéro d'un enseignant, ou enregistrer son départ. */
export function TeacherMoves({ teacher }: { teacher: TeacherRow }) {
  return (
    <>
      <DialogForm
        variant="ghost"
        label={<Icon name="pencil" size={15} />}
        ariaLabel={`Modifier ${teacher.name}`}
        title={teacher.name}
        submit="Enregistrer"
        fields={{ intent: 'updateTeacher', id: teacher.id }}
      >
        <Field label="Prénom et nom">
          <Input name="name" defaultValue={teacher.name} required />
        </Field>
        <Field
          label="Téléphone"
          hint="Ce numéro sert à se connecter : prévenez l’enseignant s’il change."
        >
          <Input name="phone" inputMode="tel" defaultValue={teacher.phone} required />
        </Field>
      </DialogForm>
      <DialogForm
        variant="ghost"
        label={<Icon name="log-out" size={15} />}
        ariaLabel={`Enregistrer le départ de ${teacher.name}`}
        title={`Départ de ${teacher.name}`}
        submit="Enregistrer le départ"
        fields={{ intent: 'leaveTeacher', id: teacher.id }}
      >
        <p className="text-[13.5px] text-neutral-700">
          Son compte est fermé et ses affectations sont retirées. Ses tâches et ses notes restent
          visibles.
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
      </DialogForm>
    </>
  );
}
