import { Platform, Text, View } from 'react-native';
import { sans, serif, site } from '../../lib/siteTheme';
import { Wrap } from './Primitives';
import { paperShadow, useSiteLayout } from './Sections';

// Visuals of cantia.ch/logiciel-suisse: the Swiss flag drawn to the official
// proportions, a "fiche suisse" card for the hero, and the "Fait en Suisse"
// band (publisher, Sion to Zurich). Every figure is real: hosting region
// eu-central-2 (Zurich), payroll references 2026 (lib/payroll/swissReferences.ts).

const RED = '#d52b1e';
const mono = (Platform.OS === 'web' ? { fontVariant: ['tabular-nums'] } : {}) as object;

// Square flag, cross arms 6/32 wide and 20/32 long (Federal Act on the
// Protection of the Swiss Coat of Arms).
export function SwissFlag({ size = 24, radius }: { size?: number; radius?: number }) {
  const arm = (size * 6) / 32;
  const len = (size * 20) / 32;
  return (
    <View
      accessibilityLabel="Drapeau suisse"
      style={{ width: size, height: size, backgroundColor: RED, borderRadius: radius ?? size * 0.12, alignItems: 'center', justifyContent: 'center' }}
    >
      <View style={{ position: 'absolute', width: len, height: arm, backgroundColor: '#fff' }} />
      <View style={{ position: 'absolute', width: arm, height: len, backgroundColor: '#fff' }} />
    </View>
  );
}

const ROWS: [string, string][] = [
  ['Hébergement', 'Zurich, CH'],
  ['Conception', 'Sion, VS'],
  ['TVA', '8,1 · 2,6 · 3,8 %'],
  ['AVS/AI/APG', '5,3 %'],
  ['Assurance chômage', '1,1 % · CHF 148’200'],
  ['Paiements', 'QR-facture · pain.001'],
  ['Langues', 'FR · DE · IT'],
];

// Hero card: a spec sheet in the Swiss typographic manner, flag in the corner.
export function SwissSpecCard() {
  const { phone } = useSiteLayout();
  return (
    <View style={[{ backgroundColor: site.white, borderRadius: 16, borderWidth: 1, borderColor: site.line, overflow: 'hidden' }, paperShadow]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: phone ? 20 : 28, paddingVertical: phone ? 18 : 22, borderBottomWidth: 1, borderBottomColor: site.line }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <SwissFlag size={phone ? 26 : 30} />
          <View>
            <Text style={[sans, { fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase', color: site.muted, fontWeight: '600' }]}>Fiche suisse</Text>
            <Text style={[sans, { fontSize: phone ? 16 : 18, color: site.ink, fontWeight: '600', marginTop: 2 }]}>Cantia</Text>
          </View>
        </View>
        <Text style={[sans, mono, { fontSize: 11, color: site.muted, textAlign: 'right', lineHeight: 16 }]}>{'47.37° N\n8.54° E'}</Text>
      </View>
      <View style={{ paddingHorizontal: phone ? 20 : 28, paddingVertical: phone ? 6 : 10 }}>
        {ROWS.map(([k, v], i) => (
          <View
            key={k}
            style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 16, paddingVertical: phone ? 11 : 13, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: site.line }}
          >
            <Text style={[sans, { fontSize: phone ? 12 : 13, color: site.muted }]}>{k}</Text>
            <Text style={[sans, mono, { fontSize: phone ? 13 : 15, color: site.ink, fontWeight: '500', textAlign: 'right' }]}>{v}</Text>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: phone ? 20 : 28, paddingVertical: 14, backgroundColor: site.bg, borderTopWidth: 1, borderTopColor: site.line }}>
        <Text style={[sans, { fontSize: 11, color: site.muted }]}>Montants officiels 2026</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: site.green }} />
          <Text style={[sans, { fontSize: 11, color: site.ink, fontWeight: '500' }]}>À jour</Text>
        </View>
      </View>
    </View>
  );
}

function Place({ name, canton, coords, role, align }: { name: string; canton: string; coords: string; role: string; align: 'left' | 'right' }) {
  return (
    <View style={{ alignItems: align === 'left' ? 'flex-start' : 'flex-end' }}>
      <Text style={[sans, { fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase', color: site.muted, fontWeight: '600' }]}>{role}</Text>
      <Text style={[serif, { fontSize: 34, color: site.ink, marginTop: 6 }]}>{name}</Text>
      <Text style={[sans, mono, { fontSize: 12, color: site.muted, marginTop: 4 }]}>{`${canton} · ${coords}`}</Text>
    </View>
  );
}

// "Fait en Suisse": who makes Cantia and where the data lives, below the grid.
export function SwissMadeBand() {
  const { phone, tablet } = useSiteLayout();
  const stacked = phone || tablet;
  return (
    <View style={{ paddingTop: phone ? 48 : 80, paddingBottom: phone ? 56 : 96, backgroundColor: site.white }}>
      <Wrap>
        <View style={{ height: 1, backgroundColor: site.line, marginBottom: phone ? 48 : 80 }} />
      </Wrap>
      <Wrap>
        <View style={{ flexDirection: stacked ? 'column' : 'row', gap: stacked ? 40 : 80, alignItems: stacked ? 'stretch' : 'center' }}>
          <View style={stacked ? undefined : { flex: 1, minWidth: 0 }}>
            <SwissFlag size={phone ? 40 : 48} />
            <Text style={[sans, { fontSize: phone ? 34 : 46, color: site.ink, letterSpacing: phone ? -1.2 : -1.8, lineHeight: phone ? 40 : 52, marginTop: 26, fontWeight: '500' }]}>
              Fait en Suisse. <Text style={serif}>Pour de vrai.</Text>
            </Text>
            <Text style={[sans, { fontSize: 15, color: site.muted, lineHeight: 27, marginTop: 18, maxWidth: 520 }]}>
              Cantia est conçu et développé à Sion, en Valais, par Ryser Creative (IDE CHE-316.009.008). Vos données sont hébergées à Zurich. Pas de maison mère à l’étranger, pas de revente de données.
            </Text>
          </View>
          <View style={[{ backgroundColor: site.bg, borderRadius: 16, borderWidth: 1, borderColor: site.line, padding: phone ? 24 : 36 }, stacked ? undefined : { flex: 1, minWidth: 0 }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <Place role="Conçu à" name="Sion" canton="VS" coords="46.23° N" align="left" />
              <Place role="Hébergé à" name="Zurich" canton="ZH" coords="47.37° N" align="right" />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 28 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: site.copper }} />
              <View style={{ flex: 1, height: 1, borderTopWidth: 1, borderStyle: 'dashed', borderColor: site.copper, marginHorizontal: 8 }} />
              <SwissFlag size={18} radius={3} />
              <View style={{ flex: 1, height: 1, borderTopWidth: 1, borderStyle: 'dashed', borderColor: site.copper, marginHorizontal: 8 }} />
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: site.copper }} />
            </View>
            <Text style={[sans, { fontSize: 12, color: site.muted, marginTop: 18, textAlign: 'center' }]}>Développement, hébergement et support en Suisse</Text>
          </View>
        </View>
      </Wrap>
    </View>
  );
}
