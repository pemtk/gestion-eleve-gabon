import type { LicenseNoticeView } from '@sge/shared';
import { Icon } from '../icon';

/** Licence bientôt expirée, ou consultation seule. Rien sur la plateforme hébergée. */
export function LicenseBanner({ notice }: { notice?: LicenseNoticeView }) {
  if (!notice?.message) return null;
  return (
    <div
      role="status"
      className="flex items-center gap-3 rounded-lg border border-accent-400 bg-accent-100 px-4 py-3 text-[13.5px] leading-snug text-accent-900"
    >
      <Icon name={notice.readOnly ? 'lock' : 'badge-check'} size={18} />
      <div className="flex-1">{notice.message}</div>
    </div>
  );
}
