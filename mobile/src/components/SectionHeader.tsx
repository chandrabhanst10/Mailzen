import { AppText } from './AppText';
import { colors, type } from '@/theme/tokens';

export function SectionHeader({ title }: { title: string }) {
  return (
    <AppText
      accessibilityRole="header"
      style={[type.sectionHeader, { color: colors.textMuted, marginBottom: 8, marginLeft: 4 }]}
    >
      {title}
    </AppText>
  );
}
