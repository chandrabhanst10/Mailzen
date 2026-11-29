import type { ColorValue } from 'react-native';
import { Icon, type IconName } from './Icon';

export function TabBarIcon({ name, color }: { name: IconName; color: ColorValue }) {
  return <Icon name={name} size={24} color={color} />;
}
