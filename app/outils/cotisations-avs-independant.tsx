import { useState } from 'react';
import { Platform, View } from 'react-native';
import { BigResult, Chips, Field, Group, Hint, Input, Lines, Note, ToolPage } from '../../components/tools/ToolPage';
import { LeadGate } from '../../components/tools/LeadGate';
import { AVS_INDEP, avsIndependent } from '../../lib/tools/calcs';
import { chf, downloadToolPdf, num, pct } from '../../lib/tools/toolPdf';
import { fill, toolCopy, toolLocale, toolPrefix, toolsChrome } from '../../lib/tools/copy';
import { spacing } from '../../lib/theme';

// Free tool: AVS/AI/APG contributions of a self-employed person, official
// 2026 scale (lib/tools/calcs.ts AVS_INDEP). Texts in lib/tools/copy.json.

const SLUG = 'cotisations-avs-independant';

export const FAQ = toolCopy(SLUG, 'fr').faq;

export default function AvsIndependentPage() {
  const locale = toolLocale();
  const L = toolCopy(SLUG, locale);
  const C = toolsChrome(locale);
  const [income, setIncome] = useState('60’000');
  const [admin, setAdmin] = useState('0');
  const [retired, setRetired] = useState(false);
  const r = avsIndependent(num(income), num(admin), retired);
  const note = retired ? L.noteRetired : r.minimum ? L.noteMinimum : r.rate >= AVS_INDEP.fullRate ? L.noteFull : L.noteScale;
  const rows = [
    ...(retired ? [{ label: L.allowanceLine, value: `CHF ${chf(Math.min(num(income), AVS_INDEP.retiredAllowance))}` }] : []),
    r.minimum ? { label: L.minimumLine, value: `CHF ${chf(r.contribution)}` } : { label: fill(L.rateLine, { r: pct(r.rate, 3).replace(/\s?%$/, '') }), value: `CHF ${chf(r.contribution)}` },
    { label: L.avs, value: `CHF ${chf(r.avs)}` },
    { label: L.ai, value: `CHF ${chf(r.ai)}` },
    { label: L.apg, value: `CHF ${chf(r.apg)}` },
    ...(r.admin > 0 ? [{ label: L.adminLine, value: `CHF ${chf(r.admin)}` }] : []),
    { label: L.total, value: `CHF ${chf(r.total)}`, strong: true },
    { label: L.quarter, value: `CHF ${chf(r.quarterly)}` },
  ];

  const pdf = () =>
    downloadToolPdf({
      title: L.pdfTitle,
      url: `cantia.ch${toolPrefix(locale)}/outils/${SLUG}`,
      inputs: [
        { label: L.pdfIncome, value: `CHF ${chf(num(income))}` },
        { label: L.pdfStatus, value: retired ? L.retired : L.working },
        { label: L.pdfAdmin, value: pct(num(admin)) },
      ],
      highlight: { label: L.result, value: `CHF ${chf(r.total)}` },
      results: rows.map(({ label, value, strong }) => ({ label, value, strong })),
      notes: [note, L.pdfNote, L.source],
      cta: L.pdfCta,
      file: `${SLUG}.pdf`,
      labels: { data: C.pdfData, result: C.pdfResult, disclaimer: C.pdfDisclaimer, dateLocale: C.dateLocale },
    });

  return (
    <ToolPage
      slug={SLUG}
      metaTitle={L.metaTitle}
      metaDescription={L.metaDescription}
      kicker={L.kicker}
      title={L.title}
      lede={L.lede}
      form={
        <Group title={L.group}>
          <Field label={L.income} hint={L.incomeHint}>
            <Input value={income} onChange={setIncome} suffix="CHF" />
          </Field>
          <Field label={L.status}>
            <Chips value={retired ? 1 : 0} onChange={(v) => setRetired(v === 1)} options={[{ value: 0, label: L.working }, { value: 1, label: L.retired }]} />
          </Field>
          <Field label={L.admin} hint={L.adminHint}>
            <Input value={admin} onChange={setAdmin} suffix="%" />
          </Field>
        </Group>
      }
      result={
        <View style={{ gap: spacing.lg }}>
          <BigResult label={L.result} value={`CHF ${chf(r.total)}`} sub={fill(L.sub, { q: chf(r.quarterly), p: pct(r.effectivePercent).replace(/\s?%$/, '') })} />
          <Lines rows={rows} />
          <Note>{note}</Note>
          <Hint>{L.source}</Hint>
          {Platform.OS === 'web' ? (
            <View style={{ gap: spacing.xs }}>
              <LeadGate source={`outil:${SLUG}`} locale={locale} onUnlock={pdf} />
              <Hint>{L.pdfHint}</Hint>
            </View>
          ) : null}
        </View>
      }
      cta={{ title: L.ctaTitle, points: L.ctaPoints }}
      faq={L.faq}
    />
  );
}
