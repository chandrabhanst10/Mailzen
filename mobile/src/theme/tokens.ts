/** Design tokens (spec §10). Light mode only. */
export const colors = {
  bg: '#F6F7F9',
  surface: '#FFFFFF',
  border: '#E4E7EC',
  inputBorder: '#D0D5DD',
  divider: '#EAECF0',

  text: '#101828',
  textSecondary: '#475467',
  textMuted: '#5B6474',
  label: '#344054',
  placeholder: '#8A94A6',
  chevron: '#98A2B3',

  primary: '#1F4FD8',
  primaryPressed: '#163BA6',
  primaryTintBg: '#EEF4FF',
  primaryTintBorder: '#C7D7FE',

  successText: '#067647',
  successBg: '#ECFDF3',

  dangerText: '#B42318',
  dangerBg: '#FEF3F2',
  dangerBorder: '#FDA29B',
  dangerRowTint: '#FFFBFA',

  warningText: '#93370D',
  warningTitle: '#7A2E0E',
  warningBg: '#FFFAEB',
  warningBorder: '#FEDF89',

  neutralBadgeText: '#344054',
  neutralBadgeBg: '#F2F4F7',

  white: '#FFFFFF',
  lockBg: '#101828',
} as const;

export const radius = {
  card: 14,
  input: 12,
  button: 12,
  smallButton: 10,
  pill: 999,
} as const;

export const spacing = {
  screen: 20,
  screenLogin: 24,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
} as const;

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export type FontWeightName = keyof typeof fonts;

export const type = {
  pageTitle: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  navTitle: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 26 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  bodyLarge: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22 },
  label: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
  sectionHeader: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.4,
    textTransform: 'uppercase' as const,
  },
} as const;

export const controls = {
  inputHeight: 50,
  formInputHeight: 48,
  searchHeight: 44,
  primaryButtonHeight: 52,
  minTouch: 44,
} as const;
