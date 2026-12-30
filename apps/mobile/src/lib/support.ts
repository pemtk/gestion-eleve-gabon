/** Contact du support, fixé à la construction de l'application. Tant qu'il n'est pas renseigné, aucun contact n'est affiché. */
export const SUPPORT = {
  email: process.env.EXPO_PUBLIC_SUPPORT_EMAIL || null,
  phone: process.env.EXPO_PUBLIC_SUPPORT_PHONE || null,
};
