import { type SessionUser, type TwoStepChallenge } from '@sge/shared';

export type Session = { accessToken: string; refreshToken: string; user: SessionUser };
/** Réponse d'une première étape : la session, ou la demande d'un second code si le compte est protégé. */
export type SignInResult = Session | TwoStepChallenge;
