import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { colors, fontSize, radius, spacing } from '../../lib/theme';

export interface PickedFile {
  uri: string;
  name: string;
  mimeType?: string | null;
  size?: number | null;
}

// A zone to drop files or whole folders on (web), or to pick files
// (everywhere). A dropped folder is walked, every file inside is sent with
// its path (« Clients/2024/liste.xlsx ») as its name.
export function FileDropZone({
  onFiles,
  busy,
  title,
  or,
  choose,
  active,
  hint,
}: {
  onFiles: (files: PickedFile[]) => void;
  busy?: string | null;
  title: string;
  or: string;
  choose: string;
  active: string;
  hint?: string;
}) {
  const ref = useRef<View>(null);
  const [over, setOver] = useState(false);
  const onFilesRef = useRef(onFiles);
  onFilesRef.current = onFiles;

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = ref.current as unknown as HTMLElement | null;
    if (!el || !el.addEventListener) return;
    let depth = 0;
    const enter = (e: DragEvent) => {
      e.preventDefault();
      depth++;
      setOver(true);
    };
    const leave = (e: DragEvent) => {
      e.preventDefault();
      depth = Math.max(0, depth - 1);
      if (!depth) setOver(false);
    };
    const overFn = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };
    const drop = async (e: DragEvent) => {
      e.preventDefault();
      depth = 0;
      setOver(false);
      const files = await filesFromDrop(e.dataTransfer);
      if (files.length) onFilesRef.current(files);
    };
    el.addEventListener('dragenter', enter);
    el.addEventListener('dragleave', leave);
    el.addEventListener('dragover', overFn);
    el.addEventListener('drop', drop);
    return () => {
      el.removeEventListener('dragenter', enter);
      el.removeEventListener('dragleave', leave);
      el.removeEventListener('dragover', overFn);
      el.removeEventListener('drop', drop);
    };
  }, []);

  async function pick() {
    const picked = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: true });
    if (picked.canceled || !picked.assets?.length) return;
    onFiles(picked.assets.map((a) => ({ uri: a.uri, name: a.name, mimeType: a.mimeType, size: a.size })));
  }

  return (
    <View ref={ref} collapsable={false} style={[styles.zone, over && styles.zoneOver]}>
      {busy ? (
        <>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.title}>{busy}</Text>
        </>
      ) : (
        <>
          <View style={styles.icon}>
            <Feather name={over ? 'download' : 'upload-cloud'} size={22} color={colors.primary} />
          </View>
          <Text style={styles.title}>{over ? active : title}</Text>
          {!over ? (
            <>
              {Platform.OS === 'web' ? <Text style={styles.or}>{or}</Text> : null}
              <Pressable onPress={pick} style={({ hovered }: any) => [styles.button, hovered && { opacity: 0.9 }]} accessibilityRole="button">
                <Text style={styles.buttonText}>{choose}</Text>
              </Pressable>
              {hint ? <Text style={styles.hint}>{hint}</Text> : null}
            </>
          ) : null}
        </>
      )}
    </View>
  );
}

// Files of a drop, folders walked (webkitGetAsEntry), hidden system files left out.
async function filesFromDrop(dt: DataTransfer | null): Promise<PickedFile[]> {
  if (!dt) return [];
  const out: File[] = [];
  const names = new Map<File, string>();
  const items = Array.from(dt.items ?? []);
  const entries = items.map((it) => (it as any).webkitGetAsEntry?.()).filter(Boolean);
  if (entries.length) {
    const walk = async (entry: any, prefix: string): Promise<void> => {
      if (entry.isFile) {
        const file: File = await new Promise((res, rej) => entry.file(res, rej));
        out.push(file);
        names.set(file, prefix + file.name);
      } else if (entry.isDirectory) {
        const reader = entry.createReader();
        // readEntries returns at most 100 at a time: read until empty.
        for (;;) {
          const batch: any[] = await new Promise((res, rej) => reader.readEntries(res, rej));
          if (!batch.length) break;
          for (const child of batch) await walk(child, `${prefix}${entry.name}/`);
        }
      }
    };
    for (const entry of entries) await walk(entry, '');
  } else {
    out.push(...Array.from(dt.files ?? []));
  }
  return out
    .filter((f) => {
      const n = names.get(f) ?? f.name;
      const base = n.split('/').pop() ?? n;
      return !base.startsWith('.') && !/^(thumbs\.db|desktop\.ini)$/i.test(base) && !n.includes('__MACOSX/');
    })
    .map((f) => ({ uri: URL.createObjectURL(f), name: names.get(f) ?? f.name, mimeType: f.type || null, size: f.size }));
}

const styles = StyleSheet.create({
  zone: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
  },
  zoneOver: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  icon: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: fontSize.md, fontWeight: '700', color: colors.text, textAlign: 'center' },
  or: { fontSize: fontSize.sm, color: colors.textMuted },
  button: { backgroundColor: colors.primary, borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: 10 },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: fontSize.sm },
  hint: { fontSize: fontSize.xs, color: colors.textMuted, textAlign: 'center', maxWidth: 520, lineHeight: 17, marginTop: 4 },
});
