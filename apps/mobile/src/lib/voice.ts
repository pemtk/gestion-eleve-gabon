import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import type { NoticeKind, NoticeLocale } from '@sge/shared';

/**
 * Lecture vocale des notifications.
 *
 * Mécanisme de repli : si un enregistrement humain existe pour le modèle et la langue
 * (`NOTICE_RECORDINGS`), il est joué ; sinon la synthèse vocale du téléphone lit le texte.
 *
 * Enregistrements : déposer les fichiers dans `assets/audio/notices/` puis les déclarer ici,
 * ex. `absence: { sg: require('../../assets/audio/notices/absence.sg.mp3') }`.
 * Les textes sango synthétisés par le téléphone restent un pis-aller (pas de voix sango native) :
 * les enregistrements sont la cible pour les parents sanguophones.
 */
const NOTICE_RECORDINGS: Partial<Record<NoticeKind, Partial<Record<NoticeLocale, number>>>> = {};

let player: AudioPlayer | null = null;
let speaking = false;

export type VoiceState = 'idle' | 'playing';

/** Arrête toute lecture en cours (enregistrement ou synthèse). */
export async function stopVoice() {
  try {
    player?.remove();
    player = null;
    if (speaking) await Speech.stop();
    speaking = false;
  } catch {
    /* la lecture était déjà terminée */
  }
}

/**
 * Joue la notification ; `onEnd` est appelé quand la lecture finit ou est arrêtée.
 * Retourne false si rien n'a pu être lu.
 */
export async function playNotice(
  kind: NoticeKind | null,
  text: string,
  locale: NoticeLocale,
  onEnd: () => void,
): Promise<boolean> {
  await stopVoice();
  const recording = kind ? NOTICE_RECORDINGS[kind]?.[locale] : undefined;
  if (recording) {
    try {
      player = createAudioPlayer(recording);
      player.addListener('playbackStatusUpdate', (status) => {
        if (status.didJustFinish) {
          player?.remove();
          player = null;
          onEnd();
        }
      });
      player.play();
      return true;
    } catch {
      player = null;
      // Enregistrement illisible : on bascule sur la synthèse ci-dessous.
    }
  }
  if (!text) return false;
  speaking = true;
  Speech.speak(text, {
    language: 'fr-FR',
    rate: 0.9,
    onDone: () => {
      speaking = false;
      onEnd();
    },
    onStopped: () => {
      speaking = false;
      onEnd();
    },
    onError: () => {
      speaking = false;
      onEnd();
    },
  });
  return true;
}
