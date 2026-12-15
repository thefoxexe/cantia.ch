import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Chips, Field, Group, Hint, Input, Lines, Note, ToolPage } from '../../components/tools/ToolPage';
import { chf } from '../../lib/tools/toolPdf';
import { toolCopy, toolLocale } from '../../lib/tools/copy';
import { downloadQuotePdf, lineAmount, quoteToolErrors, quoteToolTotals, type QuoteToolInput, type QuoteToolLine } from '../../lib/tools/quoteTool';
import { sans, site } from '../../lib/siteTheme';
import { spacing } from '../../lib/theme';

// Free tool: a simple Swiss quote (lines, VAT, total rounded to 5 centimes)
// downloaded as a PDF built in the browser. Nothing is sent or stored.
// Texts in lib/tools/copy.json (French, German, Italian).

const SLUG = 'generateur-devis';

export const FAQ = toolCopy(SLUG, 'fr').faq;

const emptyLine = (): QuoteToolLine => ({ label: '', qty: '1', unit: '', price: '' });

export default function QuoteGeneratorPage() {
  const locale = toolLocale();
  const L = toolCopy(SLUG, locale);
  const [form, setForm] = useState({
    companyName: '',
    companyAddress: '',
    companyIde: '',
    clientName: '',
    clientAddress: '',
    number: `${new Date().getFullYear()}-001`,
    object: '',
    validityDays: '30',
    conditions: '',
  });
  const [vatRate, setVatRate] = useState(8.1);
  const [lines, setLines] = useState<QuoteToolLine[]>([emptyLine(), emptyLine()]);
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState(false);

  const set = (k: keyof typeof form) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setDone(false);
  };
  const setLine = (i: number, k: keyof QuoteToolLine) => (v: string) => {
    setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
    setDone(false);
  };

  const input: QuoteToolInput = { ...form, vatRate, lines };
  const totals = quoteToolTotals(input);
  const errors = quoteToolErrors(input);
  const errText: Record<string, string> = { company: L.errCompany, client: L.errClient, lines: L.errLines };
  const err = (k: string) => (tried && errors.includes(k) ? <Note tone="warn">{errText[k]}</Note> : null);

  function download() {
    setTried(true);
    if (errors.length) return;
    const name = form.number.trim() ? `${L.file}-${form.number.trim().replace(/[^\w-]+/g, '-')}.pdf` : `${L.file}.pdf`;
    downloadQuotePdf(input, L.pdf, name);
    setDone(true);
  }

  const rows = [
    { label: L.subtotal, value: `CHF ${chf(totals.subtotal)}` },
    ...(vatRate > 0 ? [{ label: `${L.vat} ${String(vatRate).replace('.', ',')} %`, value: `CHF ${chf(totals.vat)}` }] : []),
    ...(totals.rounding ? [{ label: L.rounding, value: `CHF ${chf(totals.rounding)}` }] : []),
    { label: vatRate > 0 ? L.total : L.totalNoVat, value: `CHF ${chf(totals.total)}`, strong: true },
  ];

  return (
    <ToolPage
      slug={SLUG}
      metaTitle={L.metaTitle}
      metaDescription={L.metaDescription}
      kicker={L.kicker}
      title={L.title}
      lede={L.lede}
      form={
        <View style={{ gap: spacing.lg }}>
          <Group title={L.groupCompany}>
            <Field label={L.companyName}>
              <Input value={form.companyName} onChange={set('companyName')} text wide />
            </Field>
            {err('company')}
            <Field label={L.companyAddress} hint={L.addressHint}>
              <Input value={form.companyAddress} onChange={set('companyAddress')} lines={2} wide />
            </Field>
            <Field label={L.companyIde}>
              <Input value={form.companyIde} onChange={set('companyIde')} placeholder="CHE-123.456.789 TVA" text wide />
            </Field>
          </Group>
          <Group title={L.groupClient}>
            <Field label={L.clientName}>
              <Input value={form.clientName} onChange={set('clientName')} text wide />
            </Field>
            {err('client')}
            <Field label={L.clientAddress}>
              <Input value={form.clientAddress} onChange={set('clientAddress')} lines={2} wide />
            </Field>
          </Group>
          <Group title={L.groupQuote}>
            <View style={{ flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' }}>
              <View style={{ flex: 1, minWidth: 150 }}>
                <Field label={L.number}>
                  <Input value={form.number} onChange={set('number')} text wide />
                </Field>
              </View>
              <View style={{ width: 130 }}>
                <Field label={L.validity}>
                  <Input value={form.validityDays} onChange={set('validityDays')} suffix={L.days} />
                </Field>
              </View>
            </View>
            <Field label={L.object}>
              <Input value={form.object} onChange={set('object')} placeholder={L.objectPlaceholder} text wide />
            </Field>
            <Field label={L.conditions} hint={L.conditionsHint}>
              <Input value={form.conditions} onChange={set('conditions')} lines={3} wide />
            </Field>
          </Group>
          <Group title={L.groupLines}>
            {lines.map((l, i) => (
              <View key={i} style={{ gap: spacing.sm, paddingBottom: spacing.md, borderBottomWidth: 1, borderBottomColor: site.line }}>
                <Field label={`${L.label} ${i + 1}`}>
                  <Input value={l.label} onChange={setLine(i, 'label')} text wide />
                </Field>
                <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                  <View style={{ width: 90 }}>
                    <Field label={L.qty}>
                      <Input value={l.qty} onChange={setLine(i, 'qty')} />
                    </Field>
                  </View>
                  <View style={{ width: 90 }}>
                    <Field label={L.unit}>
                      <Input value={l.unit} onChange={setLine(i, 'unit')} placeholder="h, m², pce" text />
                    </Field>
                  </View>
                  <View style={{ flex: 1, minWidth: 130 }}>
                    <Field label={L.price}>
                      <Input value={l.price} onChange={setLine(i, 'price')} suffix="CHF" wide />
                    </Field>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[sans, { fontSize: 13, color: site.muted }]}>CHF {chf(lineAmount(l))}</Text>
                  {lines.length > 1 ? (
                    <Pressable onPress={() => setLines((ls) => ls.filter((_, j) => j !== i))} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Feather name="x" size={14} color={site.muted} />
                      <Text style={[sans, { fontSize: 13, color: site.muted }]}>{L.removeLine}</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ))}
            <Pressable onPress={() => setLines((ls) => [...ls, emptyLine()])} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' }}>
              <Feather name="plus" size={15} color={site.copper} />
              <Text style={[sans, { color: site.copper, fontSize: 14, fontWeight: '600' }]}>{L.addLine}</Text>
            </Pressable>
            {err('lines')}
          </Group>
          <Group title={L.vatRate}>
            <Chips
              value={vatRate}
              onChange={(v) => {
                setVatRate(v);
                setDone(false);
              }}
              options={[
                { value: 8.1, label: '8,1 %' },
                { value: 2.6, label: '2,6 %' },
                { value: 0, label: L.vatNone },
              ]}
            />
          </Group>
        </View>
      }
      result={
        <View style={{ gap: spacing.lg }}>
          <Lines title={L.resultTitle} rows={rows} />
          {Platform.OS === 'web' ? (
            <View style={{ gap: spacing.md }}>
              <Pressable
                onPress={download}
                accessibilityRole="button"
                style={({ hovered }: any) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 15, paddingHorizontal: 16, borderRadius: 10, backgroundColor: hovered ? site.rust : site.copper })}
              >
                <Feather name="download" size={17} color="#fff" />
                <Text style={[sans, { color: '#fff', fontSize: 15, fontWeight: '700' }]}>{L.button}</Text>
              </Pressable>
              {done ? <Note tone="ok">{L.done}</Note> : null}
              <Hint>{L.privacy}</Hint>
            </View>
          ) : null}
        </View>
      }
      cta={{ title: L.ctaTitle, points: L.ctaPoints }}
      faq={L.faq}
    />
  );
}
