import { redirect, useNavigation } from 'react-router';
import {
  ROLE_LABELS,
  WEB_HOME,
  WEB_SPACE_OF,
  type PublicBranding,
  type SessionUser,
  type TwoStepChallenge,
} from '@sge/shared';
import { DemoProfiles } from '~/components/login/DemoProfiles';
import { OtpForm } from '~/components/login/OtpForm';
import { PhoneForm } from '~/components/login/PhoneForm';
import { TwoStepForm } from '~/components/login/TwoStepForm';
import { BrandLogo } from '~/components/branding/BrandLogo';
import { LoginAside, publicLogo } from '~/components/branding/LoginAside';
import { Notice } from '~/components/ui';
import { ApiError, publicApi } from '~/lib/api.server';
import { brandStyle } from '~/lib/brand';
import { str } from '~/lib/form';
import { useManualCodes } from '~/lib/manual-codes';
import { createUserSession, getSession } from '~/lib/session.server';
import type { Route } from './+types/login';

type Session = { accessToken: string; refreshToken: string; user: SessionUser };
type Step = 'login' | 'otp' | 'two-step';
type StepState = {
  step: Step;
  phone: string;
  /** Instant de l'envoi du code ; absent quand la réponse n'est pas un envoi. */
  sentAt?: number;
  challenge?: string;
  error: string | null;
};
const TITLES: Record<Step, string> = {
  login: 'Bonjour !',
  otp: 'Code de vérification',
  'two-step': 'Deuxième étape',
};

async function brandOf(slug: string) {
  try {
    return await publicApi.get<PublicBranding>(`/public/branding/${encodeURIComponent(slug)}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404)
      throw new Response('École introuvable.', { status: 404 });
    throw e;
  }
}
const demoEnabled = () =>
  process.env.NODE_ENV !== 'production' || process.env.DEMO_LOGIN === 'true';

/** Connexion ; à l'adresse d'une école (« /connexion/… »), la page porte son nom, son logo et sa couleur. */
export async function loader({ request, params }: Route.LoaderArgs) {
  const user = (await getSession(request)).get('user');
  const space = user && WEB_SPACE_OF[user.role];
  if (space) throw redirect(WEB_HOME[space]);
  return { demo: demoEnabled(), brand: params.slug ? await brandOf(params.slug) : null };
}

/** Étape à reprendre après un refus : la même, sauf si le délai de la seconde est dépassé. */
const retryStep = (intent: string, code?: string): Step =>
  intent === 'verify' || intent === 'resend'
    ? 'otp'
    : intent === 'two-step' && code !== 'two_step_expired'
      ? 'two-step'
      : 'login';

export async function action({ request }: Route.ActionArgs): Promise<StepState | Response> {
  const fd = await request.formData();
  const intent = str(fd, 'intent');
  try {
    let session: Session | TwoStepChallenge;
    if (intent === 'demo' && demoEnabled()) {
      session = await publicApi.post<Session | TwoStepChallenge>(`/auth/demo/${str(fd, 'role')}`);
    } else if (intent === 'two-step') {
      session = await publicApi.post<Session>('/auth/two-step', {
        challenge: str(fd, 'challenge'),
        code: str(fd, 'code'),
      });
    } else if (intent === 'verify') {
      session = await publicApi.post<Session | TwoStepChallenge>('/auth/otp/verify', {
        phone: str(fd, 'phone'),
        code: str(fd, 'code'),
      });
    } else {
      // Sélecteur pays (indicatif) + saisie nationale → numéro international E.164.
      const resend = intent === 'resend';
      const phone = resend
        ? str(fd, 'phone')
        : `+${str(fd, 'dial')}${str(fd, 'phone').replace(/\D/g, '')}`;
      const mode = resend || str(fd, 'mode') === 'otp' ? 'otp' : 'password';
      const res = await publicApi.post<Session | TwoStepChallenge | { otpRequired: true }>(
        '/auth/login',
        {
          mode,
          phone,
          password: str(fd, 'password'),
        },
      );
      if ('otpRequired' in res) return { step: 'otp', phone, sentAt: Date.now(), error: null };
      session = res;
    }
    if ('twoStepRequired' in session)
      return { step: 'two-step', phone: '', challenge: session.challenge, error: null };
    if (!WEB_SPACE_OF[session.user.role]) {
      return {
        step: 'login',
        phone: '',
        error: `Le profil ${ROLE_LABELS[session.user.role].toLowerCase()} utilise l’application mobile.`,
      };
    }
    return await createUserSession(session.accessToken, session.refreshToken, session.user);
  } catch (e) {
    if (e instanceof Response) throw e;
    if (e instanceof ApiError)
      return {
        step: retryStep(intent, e.code),
        phone: str(fd, 'phone'),
        challenge: str(fd, 'challenge') || undefined,
        error: e.message,
      };
    throw e;
  }
}

export default function Login({ loaderData, actionData }: Route.ComponentProps) {
  const nav = useNavigation();
  const busy = nav.state !== 'idle';
  const manualCodes = useManualCodes();
  const step = actionData?.step ?? 'login';
  const { brand } = loaderData;

  return (
    <div
      className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]"
      style={brand ? brandStyle(brand.palette) : undefined}
    >
      <LoginAside brand={brand} />

      <main className="flex items-center justify-center px-6 py-12">
        <div className="flex w-full max-w-md flex-col gap-6">
          <BrandLogo school={publicLogo(brand)} className="h-14 self-start lg:hidden" />
          {brand && <p className="-mt-3 font-heading text-[21px] lg:hidden">{brand.name}</p>}
          <div>
            <h2 className="text-[40px] leading-none font-normal">{TITLES[step]}</h2>
            <p className="mt-2 text-[15px] text-neutral-700">
              {step === 'two-step'
                ? 'Votre compte est protégé : ouvrez votre application d’authentification.'
                : step === 'login'
                  ? 'Connectez-vous avec votre numéro de téléphone.'
                  : manualCodes
                    ? 'Saisissez le code remis par votre établissement.'
                    : 'Saisissez le code reçu par SMS.'}
            </p>
          </div>

          {actionData?.error && <Notice tone="error">{actionData.error}</Notice>}

          {step === 'two-step' ? (
            <TwoStepForm challenge={actionData!.challenge!} busy={busy} />
          ) : step === 'otp' ? (
            <OtpForm phone={actionData!.phone} sentAt={actionData!.sentAt ?? 0} busy={busy} />
          ) : (
            <PhoneForm busy={busy} />
          )}

          {loaderData.demo && step === 'login' && <DemoProfiles busy={busy} />}
        </div>
      </main>
    </div>
  );
}
