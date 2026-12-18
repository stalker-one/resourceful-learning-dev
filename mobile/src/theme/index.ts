export const colors = {
  navy: '#0B1F5C',
  blue: '#0A5CE6',
  blueDark: '#0B3FA8',
  skyTint: '#EAF3FF',
  orange: '#FF5A24',
  yellow: '#FFC72C',
  green: '#16A34A',
  red: '#DC2626',
  purple: '#7C3AED',
  text: '#0B1F5C',
  muted: '#5B6B8C',
  border: '#E3EAF6',
  bg: '#FFFFFF',
  card: '#F6F9FF',
} as const;

export const radius = { sm: 10, md: 16, lg: 22, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const font = {
  regular: 'Nunito_400Regular',
  semibold: 'Nunito_600SemiBold',
  bold: 'Nunito_700Bold',
  black: 'Nunito_900Black',
} as const;

export type KeyStage = 'ks1-2' | 'ks3' | 'gcse';
