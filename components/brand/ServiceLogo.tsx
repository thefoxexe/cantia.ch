import { Image, type StyleProp, type ImageStyle } from 'react-native';
import { SERVICE_LOGOS, type ServiceLogoName } from '../../lib/serviceLogos';

// The logo of an outside service (Google Maps, Trustpilot, App Store…),
// shown next to its name wherever Cantia mentions or links to it.
export function ServiceLogo({ name, size = 16, style }: { name: ServiceLogoName; size?: number; style?: StyleProp<ImageStyle> }) {
  return <Image source={{ uri: SERVICE_LOGOS[name] }} style={[{ width: size, height: size }, style]} resizeMode="contain" accessibilityIgnoresInvertColors />;
}
