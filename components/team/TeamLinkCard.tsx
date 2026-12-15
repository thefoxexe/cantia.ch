import { useCallback, useEffect, useState } from 'react';
import { Linking, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Button } from '../ui';
import { createTeamLink, getTeamLink, inviteUrl, revokeInvite, setTeamLinkRole } from '../../lib/api/invites';
import { fmt, teamCopy } from '../../lib/team/copy';
import { formatDate } from '../../lib/translations';
import { colors, fontSize, radius, spacing } from '../../lib/theme';
import type { OrganizationInvite } from '../../lib/types';

// The team link: one reusable invite link an administrator posts in the
// team's WhatsApp group (lib/api/invites.ts, createTeamLink). Used on the
// Équipe page, in the « Qui travaille sur ce chantier ? » window after the
// first chantier and from the planning. Without a role picker, people join
// as plain members; the role can be changed afterwards in Équipe.
export function TeamLinkCard({
  organizationId,
  organizationName,
  userId,
  atCapacity = false,
  role,
  bare = false,
}: {
  organizationId: string;
  organizationName: string;
  userId: string | undefined;
  atCapacity?: boolean;
  // Role picker of the Équipe page: the chosen custom role (null: member).
  // onPick opens the picker and calls back with the choice; onLoaded tells
  // the page which role the existing link has.
  role?: {
    roleId: string | null;
    label: string;
    color: string;
    onPick: (done: (roleId: string | null) => void) => void;
    onLoaded?: (roleId: string | null) => void;
  };
  // No frame or title (inside a window that has its own).
  bare?: boolean;
}) {
  const c = teamCopy();
  const [link, setLink] = useState<OrganizationInvite | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const l = await getTeamLink(organizationId);
    setLink(l);
    setLoaded(true);
    if (l) role?.onLoaded?.(l.role_id ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organizationId]);
  useEffect(() => {
    load();
  }, [load]);

  const url = link ? inviteUrl(link.token) : '';
  const message = fmt(c.teamLinkMessage, { org: organizationName, url });

  async function create(roleId: string | null) {
    setBusy(true);
    setMsg(null);
    const { invite, error } = await createTeamLink(organizationId, userId, roleId);
    setBusy(false);
    if (error || !invite) return setMsg(error ?? '');
    setLink(invite);
  }

  async function whatsapp() {
    const wa = `https://wa.me/?text=${encodeURIComponent(message)}`;
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.open(wa, '_blank', 'noopener');
    else await Linking.openURL(wa);
  }

  async function copy() {
    if (Platform.OS === 'web') {
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        // No clipboard: the link stays visible to copy by hand.
      }
      return;
    }
    try {
      await Share.share({ message });
    } catch {
      // Share sheet dismissed.
    }
  }

  async function off() {
    if (!link) return;
    setBusy(true);
    await revokeInvite(link.id);
    setBusy(false);
    setLink(null);
    setMsg(c.teamLinkOffDone);
  }

  const roleRow = role ? (
    <View>
      <Text style={styles.label}>{c.teamLinkRole}</Text>
      <Pressable
        // Changing the role keeps the same link (already posted in the group).
        onPress={() => role.onPick((roleId) => (link ? setTeamLinkRole(link.id, roleId).then(load) : undefined))}
        style={styles.select}
        accessibilityRole="button"
      >
        <View style={[styles.swatch, { backgroundColor: role.color }]} />
        <Text style={styles.selectText}>{role.label}</Text>
        <Feather name="chevron-down" size={14} color={colors.textMuted} />
      </Pressable>
    </View>
  ) : null;

  const body = (
    <View style={{ gap: spacing.md }}>
      {!bare ? (
        <View style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Feather name="users" size={15} color={colors.primary} />
            <Text style={styles.title}>{c.teamLinkTitle}</Text>
          </View>
          <Text style={styles.muted}>{c.teamLinkText}</Text>
        </View>
      ) : (
        <Text style={styles.muted}>{c.teamLinkText}</Text>
      )}
      {roleRow}
      {atCapacity ? <Text style={styles.warn}>{c.teamLinkFull}</Text> : null}
      {!loaded ? null : link ? (
        <View style={{ gap: spacing.sm }}>
          <View style={styles.urlBox}>
            <Text style={styles.url} numberOfLines={1} selectable>
              {url}
            </Text>
          </View>
          <Text style={styles.meta}>{fmt(c.teamLinkMeta, { count: link.uses_count ?? 0, date: formatDate(link.expires_at) })}</Text>
          <View style={styles.row}>
            <Pressable onPress={whatsapp} style={({ hovered }: any) => [styles.wa, hovered && { opacity: 0.88 }]} accessibilityRole="button">
              <Feather name="message-circle" size={15} color="#fff" />
              <Text style={styles.waText}>{c.teamLinkWhatsapp}</Text>
            </Pressable>
            <Button
              title={copied ? c.teamLinkCopied : Platform.OS === 'web' ? c.teamLinkCopy : c.share}
              icon={copied ? 'check' : Platform.OS === 'web' ? 'copy' : 'share'}
              variant="secondary"
              onPress={copy}
            />
            <Pressable onPress={off} disabled={busy} style={styles.offBtn} accessibilityRole="button">
              <Text style={styles.offText}>{c.teamLinkOff}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.row}>
          <Button title={c.teamLinkCreate} icon="link" onPress={() => create(role?.roleId ?? null)} loading={busy} disabled={busy} />
        </View>
      )}
      {msg ? <Text style={styles.muted}>{msg}</Text> : null}
    </View>
  );

  return bare ? body : <View style={styles.panel}>{body}</View>;
}

const styles = StyleSheet.create({
  panel: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, backgroundColor: colors.surface },
  title: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  muted: { fontSize: fontSize.sm, color: colors.textMuted, lineHeight: 19 },
  meta: { fontSize: fontSize.xs, color: colors.textMuted },
  warn: { fontSize: fontSize.sm, color: colors.danger, lineHeight: 19 },
  label: { fontSize: fontSize.xs, color: colors.textMuted, marginBottom: 6, fontWeight: '600' },
  select: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 9, alignSelf: 'flex-start', minWidth: 200 },
  selectText: { flex: 1, fontSize: fontSize.sm, color: colors.text },
  swatch: { width: 10, height: 10, borderRadius: 5 },
  urlBox: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: colors.bg },
  url: { fontSize: fontSize.sm, color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  wa: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#1F8F4E', borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10 },
  waText: { color: '#fff', fontSize: fontSize.sm, fontWeight: '700' },
  offBtn: { paddingHorizontal: 6, paddingVertical: 8 },
  offText: { fontSize: fontSize.sm, color: colors.danger, fontWeight: '600' },
});
