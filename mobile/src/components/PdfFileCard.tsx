import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { colors, radius } from '@/theme/tokens';
import { formatBytes } from '@/lib/format';

interface PdfFileCardProps {
  fileName: string;
  bytes: number;
  status?: ReactNode;
  right?: ReactNode;
  compact?: boolean;
}

export function PdfFileCard({ fileName, bytes, status, right, compact = false }: PdfFileCardProps) {
  return (
    <View
      style={[styles.card, compact ? styles.compact : null]}
      accessible
      accessibilityLabel={`PDF ${fileName}, ${formatBytes(bytes)}`}
    >
      <View style={styles.icon}>
        <Icon name="file" size={18} color={colors.dangerText} />
      </View>
      <View style={styles.texts}>
        <AppText weight="medium" size={14} numberOfLines={1}>
          {compact ? `${fileName} · ${formatBytes(bytes)}` : fileName}
        </AppText>
        {compact ? null : (
          <AppText size={12} color={colors.textMuted}>
            {formatBytes(bytes)}
          </AppText>
        )}
        {status}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  compact: { padding: 10, backgroundColor: colors.bg },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: colors.dangerBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: { flex: 1, gap: 2 },
});
