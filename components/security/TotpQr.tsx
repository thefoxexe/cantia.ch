import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import QRCode from 'qrcode';
import { BrandMark } from '../brand/Logo';

// The QR code of the authenticator set-up, drawn from the otpauth:// link:
// round dots, the three corner squares drawn as rounded frames, the Cantia
// mark in the middle. Error correction H (30 %) keeps it readable with the
// mark over the centre.
const INK = '#231A12';

export function TotpQr({ value, size = 220 }: { value: string; size?: number }) {
  const { dots, n } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'H' });
    const count = qr.modules.size;
    const finder = (x: number, y: number) => (x < 7 && y < 7) || (x >= count - 7 && y < 7) || (x < 7 && y >= count - 7);
    // Square left free in the middle for the mark (about 22 % of the side).
    const hole = Math.ceil(count * 0.22) | 1;
    const h0 = (count - hole) / 2;
    const inHole = (x: number, y: number) => x >= h0 - 0.5 && x < h0 + hole - 0.5 && y >= h0 - 0.5 && y < h0 + hole - 0.5;
    const list: [number, number][] = [];
    for (let y = 0; y < count; y++) for (let x = 0; x < count; x++) if (qr.modules.get(x, y) && !finder(x, y) && !inHole(x, y)) list.push([x, y]);
    return { dots: list, n: count };
  }, [value]);

  const pad = 2;
  const box = n + pad * 2;
  const corners: [number, number][] = [
    [0, 0],
    [n - 7, 0],
    [0, n - 7],
  ];
  const mark = size * 0.17;

  return (
    <View style={{ width: size, height: size }} accessibilityLabel="QR code">
      <Svg width={size} height={size} viewBox={`0 0 ${box} ${box}`}>
        <Rect x={0} y={0} width={box} height={box} rx={2.2} fill="#FFFFFF" />
        {dots.map(([x, y]) => (
          <Circle key={`${x}-${y}`} cx={x + pad + 0.5} cy={y + pad + 0.5} r={0.46} fill={INK} />
        ))}
        {corners.map(([x, y]) => (
          <Path
            key={`f${x}-${y}`}
            fill={INK}
            fillRule="evenodd"
            d={`${roundRect(x + pad, y + pad, 7, 7, 2.1)} ${roundRect(x + pad + 1, y + pad + 1, 5, 5, 1.4)} ${roundRect(x + pad + 2, y + pad + 2, 3, 3, 0.9)}`}
          />
        ))}
      </Svg>
      <View
        style={{
          position: 'absolute',
          left: (size - mark - 10) / 2,
          top: (size - mark - 10) / 2,
          width: mark + 10,
          height: mark + 10,
          borderRadius: (mark + 10) * 0.24,
          backgroundColor: '#FFFFFF',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <BrandMark size={mark} />
      </View>
    </View>
  );
}

function roundRect(x: number, y: number, w: number, h: number, r: number): string {
  return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 -${r} ${r}h-${w - 2 * r}a${r} ${r} 0 0 1 -${r} -${r}v-${h - 2 * r}a${r} ${r} 0 0 1 ${r} -${r}z`;
}

