/**
 * Serveur sans SMS (`SMS_DELIVERY=manual`, réglage d'une installation locale) : le code de vérification est créé par la direction
 * ou l'administrateur, qui le remet en main propre.
 */
export const manualCodes = () => process.env.SMS_DELIVERY === 'manual';
