import { useEffect, useRef } from 'react';
import { Form, redirect, useRevalidator } from 'react-router';
import { randomUUID } from 'node:crypto';
import type { Contact, Message, ThreadSummary } from '@sge/shared';
import { Icon } from '~/components/icon';
import { PageHeader } from '~/components/blocks';
import { Conversation } from '~/components/messages/Conversation';
import { ConversationList } from '~/components/messages/ConversationList';
import { Button, Notice, Section, Select } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import type { Route } from './+types/messages';

export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  const id = new URL(request.url).searchParams.get('t');
  const [threads, contacts] = await Promise.all([
    api.get<ThreadSummary[]>('/threads'),
    api.get<Contact[]>('/threads/contacts'),
  ]);
  const selected = id ? (threads.find((t) => t.id === id) ?? null) : null;
  const messages = selected ? await api.get<Message[]>(`/threads/${selected.id}/messages`) : [];
  // Ouvrir une conversation la marque comme lue (les non-lus de la liste sont ceux d'avant l'ouverture).
  if (selected) await api.post(`/threads/${selected.id}/read`, {});
  return { threads, contacts, selected, messages };
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  if (str(fd, 'intent') === 'start') {
    const t = await api.post<ThreadSummary>('/threads', { contact: str(fd, 'contact') });
    throw redirect(`/ecole/messages?t=${t.id}`);
  }
  const thread = str(fd, 'thread');
  return run(async () => {
    const fileId = await api.uploadIfAny(fd, 'file', 'message');
    return api.post(`/threads/${thread}/messages`, {
      text: str(fd, 'text') || undefined,
      fileId,
      clientId: `w-${randomUUID()}`,
    });
  }, 'Message envoyé.');
}

/** Messagerie de l'école : conversations, lecture et réponse. */
export default function Messages({ loaderData: d, actionData }: Route.ComponentProps) {
  const { revalidate, state } = useRevalidator();
  const form = useRef<HTMLFormElement>(null);
  // Actualisation par interrogation toutes les 10 s, onglet visible seulement.
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible' && state === 'idle') revalidate();
    }, 10_000);
    return () => clearInterval(timer);
  }, [revalidate, state]);
  useEffect(() => {
    if (actionData?.ok) form.current?.reset();
  }, [actionData]);
  return (
    <>
      <PageHeader kicker="Communication" title="Messages" />
      {actionData && !actionData.ok && <Notice tone="error">{actionData.error}</Notice>}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className="flex flex-col gap-5">
          <Section title="Nouvelle conversation">
            <Form method="post" className="flex gap-2">
              <input type="hidden" name="intent" value="start" />
              <Select name="contact" required aria-label="Destinataire" className="min-w-0 flex-1">
                <option value="">Choisir une personne…</option>
                {d.contacts.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.name} — {c.label}
                  </option>
                ))}
              </Select>
              <Button type="submit" icon="plus">
                Écrire
              </Button>
            </Form>
          </Section>
          <ConversationList threads={d.threads} selectedId={d.selected?.id} />
        </div>
        <Section
          className={d.selected ? 'order-first xl:order-none' : undefined}
          title={d.selected ? `${d.selected.name} · ${d.selected.kind}` : 'Conversation'}
        >
          {!d.selected && (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-center">
              <span className="grid h-14 w-14 place-items-center rounded-full border-[1.5px] border-accent-400 text-accent-700">
                <Icon name="message-circle" size={26} />
              </span>
              <p className="max-w-xs text-[14px] text-neutral-700">
                Choisissez une conversation à gauche, ou écrivez à un parent ou à un enseignant avec
                « Nouvelle conversation ».
              </p>
            </div>
          )}
          {d.selected && <Conversation thread={d.selected} messages={d.messages} formRef={form} />}
        </Section>
      </div>
    </>
  );
}
