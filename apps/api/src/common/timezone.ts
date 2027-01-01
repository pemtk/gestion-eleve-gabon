/**
 * Fuseau des pays couverts (UTC+1 toute l'année), quel que soit celui du serveur : « aujourd'hui », les heures et les
 * échéances sont celles de l'école. À importer avant tout calcul de date.
 */
export const SCHOOL_TIME_ZONE = 'Africa/Bangui';
process.env.TZ = SCHOOL_TIME_ZONE;
