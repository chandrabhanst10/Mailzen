import { AppText } from '@/components/AppText';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';

export default function Placeholder() {
  return (
    <Screen header={<ScreenHeader title="Mail connection" />}>
      <AppText>Built in a later feature.</AppText>
    </Screen>
  );
}
