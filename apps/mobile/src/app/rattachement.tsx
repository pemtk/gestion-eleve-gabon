import { Redirect, useLocalSearchParams } from 'expo-router';

/** Lien sge://rattachement?code=… (QR scanné hors de l'app) : renvoie vers l'écran de rattachement. */
export default function RattachementRedirect() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  return <Redirect href={{ pathname: '/parent/ajouter', params: { code: code ?? '' } }} />;
}
