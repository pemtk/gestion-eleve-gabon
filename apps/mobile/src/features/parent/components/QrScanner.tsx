import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Linking from 'expo-linking';
import { useRef } from 'react';
import { View } from 'react-native';
import { Icon } from '@/components/icon';
import { Btn, Muted } from '@/components/ui';
import { C, R } from '@/theme';

const LINK_CODE = /^sge:\/\/rattachement\?code=(\d{8})(?!\d)/;
const BARE_CODE = /^\d{8}$/;

/** Code à 8 chiffres d'un QR de rattachement : lien sge://rattachement?code=… ou chiffres seuls. */
export const parseLinkCode = (raw: string): string | null => {
  const t = raw.trim();
  return LINK_CODE.exec(t)?.[1] ?? (BARE_CODE.test(t) ? t : null);
};

/** Cadre de scan : gère la permission caméra puis lit le QR remis par l'école (un seul tir par montage). */
export function QrScanner({
  onCode,
  onInvalid,
}: {
  onCode: (code: string) => void;
  onInvalid: () => void;
}) {
  const [permission, request] = useCameraPermissions();
  const done = useRef(false);
  const lastInvalid = useRef(0);

  const scanned = ({ data }: { data: string }) => {
    if (done.current) return;
    const code = parseLinkCode(data);
    if (code) {
      done.current = true;
      onCode(code);
    } else if (Date.now() - lastInvalid.current > 2500) {
      lastInvalid.current = Date.now();
      onInvalid();
    }
  };

  const box = { borderRadius: R.lg, overflow: 'hidden' as const, minHeight: 220 };
  if (!permission) return <View style={{ ...box, backgroundColor: C.n[100] }} />;
  if (!permission.granted)
    return (
      <View
        style={{
          ...box,
          borderWidth: 1.5,
          borderStyle: 'dashed',
          borderColor: C.a[400],
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          padding: 18,
        }}
      >
        <Icon name="camera-off" size={36} color={C.a[700]} />
        {permission.canAskAgain ? (
          <>
            <Muted style={{ textAlign: 'center' }}>
              La caméra sert uniquement à lire le QR code remis par l’école.
            </Muted>
            <Btn variant="secondary" label="Autoriser la caméra" onPress={request} />
          </>
        ) : (
          <>
            <Muted style={{ textAlign: 'center' }}>
              Caméra refusée dans les réglages du téléphone. Autorisez-la, ou saisissez le code à la
              main.
            </Muted>
            <Btn
              variant="secondary"
              label="Ouvrir les réglages"
              onPress={() => Linking.openSettings()}
            />
          </>
        )}
      </View>
    );
  return (
    <View style={box}>
      <CameraView
        style={{ height: 220 }}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={scanned}
      />
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          alignItems: 'center',
          justifyContent: 'center',
        }}
        pointerEvents="none"
      >
        <View
          style={{
            width: 150,
            height: 150,
            borderWidth: 2,
            borderColor: '#fff',
            borderRadius: 14,
          }}
        />
      </View>
    </View>
  );
}
