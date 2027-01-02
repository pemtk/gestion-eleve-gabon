import type { RefObject } from 'react';
import { Form } from 'react-router';
import type { Message, ThreadSummary } from '@sge/shared';
import { Icon } from '~/components/icon';
import { Button, FilePicker, Textarea, cx } from '~/components/ui';

/** Messages d'une conversation et réponse, avec une image si besoin. */
export function Conversation({
  thread,
  messages,
  formRef,
}: {
  thread: ThreadSummary;
  messages: Message[];
  formRef: RefObject<HTMLFormElement | null>;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div aria-live="polite" className="flex max-h-[28rem] flex-col gap-2 overflow-y-auto pr-1">
        {messages.map((m) => (
          <div
            key={m.id}
            className={cx(
              'max-w-[82%] rounded-lg border px-3 py-2 text-[14px]',
              m.mine
                ? 'self-end border-accent-300 bg-accent-100'
                : 'self-start border-divider bg-neutral-100',
            )}
          >
            {!m.mine && thread.group && m.sender && (
              <div className="text-[12px] font-semibold text-accent-800">{m.sender}</div>
            )}
            {m.fileId && (
              <a href={`/fichiers/${m.fileId}`} target="_blank" rel="noreferrer">
                <img
                  src={`/fichiers/${m.fileId}`}
                  alt="Image envoyée"
                  className="mb-1 max-h-48 rounded-md"
                />
              </a>
            )}
            {m.text && <div className="whitespace-pre-wrap">{m.text}</div>}
            <div className="text-right text-[11px] text-neutral-600">{m.time}</div>
          </div>
        ))}
        {!messages.length && (
          <p className="text-[13.5px] italic text-neutral-600">Aucun message.</p>
        )}
      </div>
      {thread.canPost !== false ? (
        <Form
          ref={formRef}
          method="post"
          encType="multipart/form-data"
          className="flex flex-col gap-3 border-t border-divider pt-3"
        >
          <input type="hidden" name="thread" value={thread.id} />
          <Textarea
            name="text"
            rows={3}
            maxLength={2000}
            placeholder="Écrire un message…"
            aria-label="Message"
          />
          <FilePicker name="file" kind="message" label="Joindre une image" />
          <div className="flex justify-end">
            <Button type="submit" icon="send">
              Envoyer
            </Button>
          </div>
        </Form>
      ) : (
        <p className="flex items-center gap-2 border-t border-divider pt-3 text-[13px] text-neutral-700">
          <Icon name="lock" size={14} />
          Vous ne pouvez pas écrire dans cette conversation.
        </p>
      )}
    </div>
  );
}
