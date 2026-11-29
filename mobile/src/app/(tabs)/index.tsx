import { AppText } from '@/components/AppText';
import { Screen } from '@/components/Screen';

export default function Placeholder() {
  return (
    <Screen>
      <AppText weight="bold" size={28} lineHeight={34}>
        New application
      </AppText>
      <AppText>Built in a later feature.</AppText>
    </Screen>
  );
}
