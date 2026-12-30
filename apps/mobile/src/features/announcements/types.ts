/** Annonce reçue de l'école ou d'un enseignant. */
export interface Announcement {
  id: string;
  title: string;
  message: string;
  from: string;
  target: string | null;
  when: string;
  mine: boolean;
  attachment: { id: string; name: string } | null;
}
