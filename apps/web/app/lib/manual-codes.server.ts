/** Même réglage que l'API (`SMS_DELIVERY`) : « manual » = aucun SMS, codes remis en main propre. */
export const manualCodes = () => process.env.SMS_DELIVERY === 'manual';

/** Message après la création d'un compte : le SMS est parti, ou un code reste à remettre. */
export const invited = (done: string, bySms: string) =>
  manualCodes()
    ? `${done} Remettez à la personne un code depuis la page « Codes d’activation ».`
    : `${done} ${bySms}`;
