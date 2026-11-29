import type { ColorValue } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName =
  | 'paper-plane'
  | 'line-chart'
  | 'gear'
  | 'chevron-right'
  | 'chevron-left'
  | 'chevron-down'
  | 'eye'
  | 'eye-off'
  | 'mail'
  | 'file'
  | 'search'
  | 'pencil'
  | 'trash'
  | 'info'
  | 'phone'
  | 'warning'
  | 'face-id'
  | 'lock'
  | 'plus'
  | 'check'
  | 'x'
  | 'wifi-off'
  | 'arrow-right';

interface IconProps {
  name: IconName;
  size?: number;
  color: ColorValue;
  strokeWidth?: number;
}

/** 2 px stroke icons drawn with react-native-svg (bundled in Expo Go). */
export function Icon({ name, size = 20, color, strokeWidth = 2 }: IconProps) {
  const p = {
    stroke: color,
    strokeWidth,
    fill: 'none' as const,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      {renderPaths(name, p)}
    </Svg>
  );
}

type PathProps = {
  stroke: ColorValue;
  strokeWidth: number;
  fill: 'none';
  strokeLinecap: 'round';
  strokeLinejoin: 'round';
};

function renderPaths(name: IconName, p: PathProps) {
  switch (name) {
    case 'paper-plane':
      return (
        <>
          <Path {...p} d="M22 2 11 13" />
          <Path {...p} d="M22 2 15 22l-4-9-9-4 20-7Z" />
        </>
      );
    case 'line-chart':
      return (
        <>
          <Path {...p} d="M3 3v18h18" />
          <Path {...p} d="m7 15 4-4 3 3 6-6" />
        </>
      );
    case 'gear':
      return (
        <>
          <Circle {...p} cx="12" cy="12" r="3" />
          <Path
            {...p}
            d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"
          />
        </>
      );
    case 'chevron-right':
      return <Path {...p} d="m9 18 6-6-6-6" />;
    case 'chevron-left':
      return <Path {...p} d="m15 18-6-6 6-6" />;
    case 'chevron-down':
      return <Path {...p} d="m6 9 6 6 6-6" />;
    case 'eye':
      return (
        <>
          <Path {...p} d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
          <Circle {...p} cx="12" cy="12" r="3" />
        </>
      );
    case 'eye-off':
      return (
        <>
          <Path {...p} d="M9.9 4.2A10.6 10.6 0 0 1 12 4c6.5 0 10 8 10 8a17.6 17.6 0 0 1-2.2 3.2" />
          <Path {...p} d="M6.6 6.6A17.5 17.5 0 0 0 2 12s3.5 8 10 8a9.7 9.7 0 0 0 5.4-1.6" />
          <Path {...p} d="M14.1 14.1a3 3 0 1 1-4.2-4.2" />
          <Path {...p} d="m2 2 20 20" />
        </>
      );
    case 'mail':
      return (
        <>
          <Rect {...p} x="2" y="4" width="20" height="16" rx="2" />
          <Path {...p} d="m22 7-10 6L2 7" />
        </>
      );
    case 'file':
      return (
        <>
          <Path {...p} d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
          <Path {...p} d="M14 2v6h6" />
          <Path {...p} d="M9 13h6M9 17h4" />
        </>
      );
    case 'search':
      return (
        <>
          <Circle {...p} cx="11" cy="11" r="7" />
          <Path {...p} d="m21 21-4.3-4.3" />
        </>
      );
    case 'pencil':
      return (
        <>
          <Path {...p} d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
          <Path {...p} d="m15 5 4 4" />
        </>
      );
    case 'trash':
      return (
        <>
          <Path {...p} d="M3 6h18" />
          <Path {...p} d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
          <Path {...p} d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
          <Path {...p} d="M10 11v6M14 11v6" />
        </>
      );
    case 'info':
      return (
        <>
          <Circle {...p} cx="12" cy="12" r="10" />
          <Path {...p} d="M12 16v-4M12 8h.01" />
        </>
      );
    case 'phone':
      return (
        <>
          <Rect {...p} x="6" y="2" width="12" height="20" rx="2.5" />
          <Path {...p} d="M11 18h2" />
        </>
      );
    case 'warning':
      return (
        <>
          <Path
            {...p}
            d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"
          />
          <Path {...p} d="M12 9v4M12 17h.01" />
        </>
      );
    case 'face-id':
      return (
        <>
          <Path
            {...p}
            d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"
          />
          <Path {...p} d="M8 9v1.5M16 9v1.5M12 9v4.5h-1" />
          <Path {...p} d="M8.5 16a5 5 0 0 0 7 0" />
        </>
      );
    case 'lock':
      return (
        <>
          <Rect {...p} x="4" y="11" width="16" height="10" rx="2" />
          <Path {...p} d="M8 11V7a4 4 0 0 1 8 0v4" />
        </>
      );
    case 'plus':
      return <Path {...p} d="M12 5v14M5 12h14" />;
    case 'check':
      return <Path {...p} d="M20 6 9 17l-5-5" />;
    case 'x':
      return <Path {...p} d="M18 6 6 18M6 6l12 12" />;
    case 'wifi-off':
      return (
        <>
          <Path {...p} d="m2 2 20 20" />
          <Path
            {...p}
            d="M8.5 16.5a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5.2-2.8M19 12.9a10 10 0 0 0-2.3-1.6M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8A15 15 0 0 0 10.7 5"
          />
          <Path {...p} d="M12 20h.01" />
        </>
      );
    case 'arrow-right':
      return <Path {...p} d="M5 12h14M13 6l6 6-6 6" />;
  }
}
