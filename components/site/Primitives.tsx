import { forwardRef, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions, type PressableProps, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { Link } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { gutter, sans, serif, site } from '../../lib/siteTheme';
import { releaseHydrationViewport } from '../../lib/hydrationViewport';
import { localHref } from '../../lib/site/localPaths';

// Building blocks of the public sites (cantia.ch, accounting, partners):
// the 1320 px column, the small copper surtitle, headlines with their
// italic serif half, and the two kinds of call to action.

// A Pressable that tracks hover itself. Expo Router's <Link asChild> merges
// the child's style into an array, which drops Pressable's style functions
// ({ hovered }) => ..., so hover styles go through `base` / `hover` instead.
type HoverProps = Omit<PressableProps, 'style' | 'children'> & {
  base?: StyleProp<ViewStyle>;
  hover?: StyleProp<ViewStyle>;
  children?: React.ReactNode | ((hovered: boolean) => React.ReactNode);
};
export const Hover = forwardRef<View, HoverProps>(function Hover({ base, hover, children, onHoverIn, onHoverOut, ...rest }, ref) {
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      ref={ref}
      {...rest}
      onHoverIn={(e) => {
        setHovered(true);
        onHoverIn?.(e);
      }}
      onHoverOut={(e) => {
        setHovered(false);
        onHoverOut?.(e);
      }}
      style={[base, hovered && hover]}
    >
      {typeof children === 'function' ? children(hovered) : children}
    </Pressable>
  );
});

export function Wrap({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { width } = useWindowDimensions();
  return <View style={[{ width: '100%', maxWidth: site.maxWidth, marginHorizontal: 'auto', paddingHorizontal: gutter(width) }, style]}>{children}</View>;
}

// The small uppercase label above titles was removed from the whole site
// (December 2026): it is one of the marks of a generated page. Only a label
// that is the sole title of a block (`label`) is still shown, in plain text.
export function Eyebrow({ children, color = site.ink, style, label }: { children: string; color?: string; style?: StyleProp<TextStyle>; label?: boolean }) {
  if (!label) return null;
  return <Text style={[sans, styles.blockLabel, { color }, style]}>{children}</Text>;
}

// A headline in two parts: the plain sans line and the copper serif accent
// on its own line ("La suite logique / de vos projets.").
// French typography: no line may start with « ? ! : ; ».
const nbsp = (s: string) => s.replace(/ ([?!:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');

// The accent line of the home title: « de vos » fixed and the word after it
// on a 3D wheel (projets, chantiers, mandats…) that turns up every few
// seconds, the word leaving backwards at the top and the next one coming up
// from below. Always one line. The first word is the one pre-rendered for
// search engines; still for people who ask their system for less motion.
const WHEEL_CSS = `
.hw-line{white-space:nowrap}
.hw-wheel{display:inline-block;position:relative;perspective:4em;vertical-align:top}
.hw-word{display:inline-block;backface-visibility:hidden;transform-origin:50% 50% -0.42em}
.hw-out{position:absolute;left:0;top:0;animation:hw-out .62s cubic-bezier(.45,0,.2,1) forwards}
.hw-in{animation:hw-in .62s cubic-bezier(.45,0,.2,1) both}
@keyframes hw-out{from{transform:rotateX(0)}to{transform:rotateX(90deg)}}
@keyframes hw-in{from{transform:rotateX(-90deg)}to{transform:rotateX(0)}}
@media (prefers-reduced-motion: reduce){.hw-out{display:none}.hw-in{animation:none}}
`;

function AccentWheel({ prefix, words }: { prefix: string; words: string[] }) {
  const [{ index, prev }, setTurn] = useState<{ index: number; prev: number | null }>({ index: 0, prev: null });
  useEffect(() => {
    if (words.length < 2) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => {
      setTurn((t) => ({ index: (t.index + 1) % words.length, prev: t.index }));
    }, 2600);
    return () => clearInterval(timer);
  }, [words.length]);
  if (Platform.OS !== 'web') return <>{`${prefix} ${words[0]}`}</>;
  return (
    <span className="hw-line">
      <style dangerouslySetInnerHTML={{ __html: WHEEL_CSS }} />
      {prefix}
      {'\u00a0'}
      <span className="hw-wheel">
        {prev !== null ? (
          <span key={`o${prev}-${index}`} className="hw-word hw-out" aria-hidden>
            {words[prev]}
          </span>
        ) : null}
        <span key={`i${index}`} className={prev !== null ? 'hw-word hw-in' : 'hw-word'}>
          {words[index]}
        </span>
      </span>
    </span>
  );
}

export function Headline({
  plain: rawPlain,
  accent: rawAccent,
  accentWheel,
  level = 2,
  size,
  accentColor = site.copper,
  color = site.ink,
  style,
  inline = false,
  semanticLevel,
}: {
  plain: string;
  accent?: string;
  level?: 1 | 2 | 3;
  // The heading level read by search engines and screen readers when it
  // differs from the look (a slogan drawn as a title under a keyword H1).
  semanticLevel?: 1 | 2 | 3;
  size: number;
  accentColor?: string;
  color?: string;
  style?: StyleProp<TextStyle>;
  inline?: boolean;
  // The home title's accent as a fixed start and words on a wheel (level 1
  // only); accent stays the first line, for search engines.
  accentWheel?: { prefix: string; words: string[] };
}) {
  const plain = nbsp(rawPlain);
  const accent = rawAccent === undefined ? undefined : nbsp(rawAccent);
  const tracking = level === 1 ? -size * 0.055 : -size * 0.045;
  // Section titles read as one plain sentence (December 2026): the copper
  // serif second line is kept for the page title only.
  if (level !== 1) {
    return (
      <Text role="heading" aria-level={semanticLevel ?? level} style={[sans, { color, fontSize: size, lineHeight: size * 1.13, letterSpacing: tracking, fontWeight: '400' }, style]}>
        {accent ? `${plain} ${accent}` : plain}
      </Text>
    );
  }
  return (
    // The page title is the H1 now that the keyword line above it is gone.
    <Text role="heading" aria-level={1} style={[sans, { color, fontSize: size, lineHeight: size * (level === 1 ? 1.02 : 1.13), letterSpacing: tracking, fontWeight: level === 1 ? '500' : '400' }, style]}>
      {plain}
      {accent ? (
        <>
          {inline ? ' ' : '\n'}
          {accentWheel && accentWheel.words.length > 1 ? (
            <Text style={[serif, { color: accentColor, letterSpacing: -size * 0.027, lineHeight: size * 1.12 }]}>
              <AccentWheel prefix={accentWheel.prefix} words={accentWheel.words} />
            </Text>
          ) : (
            <Text style={[serif, { color: accentColor, letterSpacing: level === 1 ? -size * 0.027 : -size * 0.02, lineHeight: size * 1.12 }]}>{accent}</Text>
          )}
        </>
      ) : null}
    </Text>
  );
}

// The keyword line of a page, from its SEO title without the brand.
export function keywordOf(seoTitle: string): string {
  return seoTitle.replace(/\s*[|–-]\s*Cantia\s*$/, '').trim();
}

// The page's H1 when the big title is a slogan: a short line in the eyebrow's
// place carrying what the page is about (« Logiciel de gestion de chantier… »).
// Not shown any more (December 2026): it looked like a label above the
// title. The page title below becomes the H1.
export function KeywordH1(_props: { children: string; style?: StyleProp<TextStyle> }) {
  return null;
}

function KeywordH1Unused({ children, style }: { children: string; style?: StyleProp<TextStyle> }) {
  const { width } = useWindowDimensions();
  const phone = width <= 760;
  return (
    <Text role="heading" aria-level={1} style={[sans, styles.keywordH1, { fontSize: phone ? 12 : 13.5, lineHeight: phone ? 17 : 19 }, style]}>
      {children}
    </Text>
  );
}

type BtnTone = 'copper' | 'ink' | 'sand' | 'light';
const TONES: Record<BtnTone, { bg: string; fg: string; hover: string; border?: string; hoverFg?: string }> = {
  copper: { bg: site.copper, fg: '#ffffff', hover: site.rust },
  ink: { bg: site.ink, fg: '#ffffff', hover: '#3a3f35' },
  sand: { bg: '#e3d1ba', fg: '#4c4b3c', hover: '#d9c3a8' },
  light: { bg: '#ffffff', fg: site.ink, hover: '#ffffff', border: site.line, hoverFg: site.copper },
};

// `external`: a file or another site (PDF download…), opened in a new tab
// instead of being routed inside the app.
export function Btn({ label, href, tone = 'copper', large = false, small = false, block = false, external = false, onPress }: { label: string; href: string; tone?: BtnTone; large?: boolean; small?: boolean; block?: boolean; external?: boolean; onPress?: () => void }) {
  const t = TONES[tone];
  const button = (
    <Hover
      accessibilityRole="link"
      onPress={onPress ?? (external ? () => { if (Platform.OS === 'web' && typeof window !== 'undefined') window.open(href, '_blank', 'noopener'); } : undefined)}
      base={[styles.btn, large && styles.btnLarge, small && styles.btnSmall, block && { alignSelf: 'stretch' }, { backgroundColor: t.bg, borderColor: t.border ?? t.bg }]}
      hover={{ backgroundColor: t.hover, borderColor: t.hoverFg ?? t.hover }}
    >
      {(hovered) => (
        <>
          <Text style={[sans, styles.btnText, large && styles.btnTextLarge, small && { fontSize: 11 }, { color: hovered && t.hoverFg ? t.hoverFg : t.fg }]}>{label}</Text>
          <Feather name={external ? 'download' : 'arrow-right'} size={large ? 16 : 14} color={hovered && t.hoverFg ? t.hoverFg : t.fg} />
        </>
      )}
    </Hover>
  );
  // onPress: an action on the page itself (e.g. scroll to a form), no link.
  if (external || onPress) return button;
  return (
    <Link href={localHref(href) as any} asChild>
      {button}
    </Link>
  );
}

export function TextLink({ label, href, color = site.ink, size = 12 }: { label: string; href: string; color?: string; size?: number }) {
  return (
    <Link href={localHref(href) as any} asChild>
      <Hover accessibilityRole="link" base={styles.textLink} hover={{ opacity: 0.75 }}>
        <Text style={[sans, { color, fontSize: size, fontWeight: '600' }]}>{label}</Text>
        <Feather name="arrow-right" size={size + 2} color={color} />
      </Hover>
    </Link>
  );
}

export function Micro({ children, color = site.muted, style }: { children: string; color?: string; style?: StyleProp<TextStyle> }) {
  return <Text style={[sans, { fontSize: 10, color, marginTop: 12, lineHeight: 15 }, style]}>{children}</Text>;
}

const styles = StyleSheet.create({
  blockLabel: { fontSize: 15, fontWeight: '600', letterSpacing: -0.2 },
  eyebrow: { fontWeight: '600' },
  keywordH1: { color: site.copper, fontWeight: '600', letterSpacing: 0.1, maxWidth: 560 },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
    paddingVertical: 14,
    paddingHorizontal: 21,
    borderRadius: 5,
    borderWidth: 1,
    alignSelf: 'flex-start',
    flexShrink: 0,
  },
  btnSmall: { paddingVertical: 11, paddingHorizontal: 14, gap: 12 },
  btnLarge: { paddingVertical: 17, paddingHorizontal: 26, gap: 28 },
  btnText: { fontSize: 12, fontWeight: '600' },
  btnTextLarge: { fontSize: 14 },
  textLink: { flexDirection: 'row', alignItems: 'center', gap: 14, alignSelf: 'flex-start' },
});

// Marks the document as a site page while mounted (see SITE_SCOPE_CSS in
// lib/site/fontFaces.ts): default text takes the site typeface. Every site
// page calls it, so it also ends the hydration viewport
// (lib/hydrationViewport): the page has mounted, the real width applies now
// instead of after the 1.5 s fallback.
export function useSiteFontScope() {
  useEffect(() => {
    releaseHydrationViewport();
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const html = document.documentElement;
    html.setAttribute('data-site', '');
    return () => html.removeAttribute('data-site');
  }, []);
}
