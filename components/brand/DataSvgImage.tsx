import { Image, Platform, View, type StyleProp, type ImageStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';

// Shows a logo stored as an SVG data URI (data:image/svg+xml;base64,…).
// The browser reads those in a plain <Image>; Android and iOS do not and
// left an empty white tile (the Google Authenticator logo in Compte >
// Sécurité), so on the phone the SVG is decoded and drawn with SvgXml.
function decode(uri: string): string | null {
  const m = uri.match(/^data:image\/svg\+xml(;base64)?,(.*)$/s);
  if (!m) return null;
  try {
    if (!m[1]) return decodeURIComponent(m[2]);
    const bin = atob(m[2]);
    // atob gives one character per byte: read them back as UTF-8 text
    // (no TextDecoder, which Hermes does not always ship).
    let pct = '';
    for (let i = 0; i < bin.length; i++) pct += '%' + bin.charCodeAt(i).toString(16).padStart(2, '0');
    return decodeURIComponent(pct);
  } catch {
    return null;
  }
}

export function DataSvgImage({ uri, width, height, style }: { uri: string; width: number; height: number; style?: StyleProp<ImageStyle> }) {
  if (Platform.OS !== 'web') {
    const xml = decode(uri);
    if (xml) {
      return (
        <View style={[{ width, height }, style as any]}>
          <SvgXml xml={xml} width={width} height={height} />
        </View>
      );
    }
  }
  return <Image source={{ uri }} style={[{ width, height }, style]} resizeMode="contain" accessibilityIgnoresInvertColors />;
}
