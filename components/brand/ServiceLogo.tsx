import { type StyleProp, type ImageStyle } from 'react-native';
import { DataSvgImage } from './DataSvgImage';
import { SERVICE_LOGOS, type ServiceLogoName } from '../../lib/serviceLogos';

// The logo of an outside service (Google Maps, Trustpilot, App Store…),
// shown next to its name wherever Cantia mentions or links to it.
export function ServiceLogo({ name, size = 16, style }: { name: ServiceLogoName; size?: number; style?: StyleProp<ImageStyle> }) {
  return <DataSvgImage uri={SERVICE_LOGOS[name]} width={size} height={size} style={style} />;
}
