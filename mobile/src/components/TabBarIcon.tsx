import { Icon, type IconName } from './Icon';

export function TabBarIcon({ name, color }: { name: IconName; color: string }) {
  return <Icon name={name} size={24} color={color} />;
}
