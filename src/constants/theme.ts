// Joanna's look (Ember): soft stone by day, the warm dark of a candlelit room for prayer.

export const Colors = {
  parchment: '#ECE7E1',
  paper: '#F7F4F0',
  sand: '#E2DBD2',
  border: '#DED6CC',
  borderStrong: '#CFC5B9',
  ink: '#2A221C',
  inkSoft: '#4E4136',
  brown: '#6A5A4C', // secondary text; passes 4.5:1 on the stone page
  night: '#3A2C22',
  nightDeep: '#1A1411',
  nightRaised: '#4A3A2E',
  nightBorder: '#584635',
  moon: '#F6EEE3',
  moonSoft: '#D8C7B4',
  moonMuted: '#E8DCCB',
  selectedBg: '#EFE4D6',
  answeredBg: '#DFEBD9',
  answeredInk: '#2F5130',
  danger: '#8C2F2F',
  // Candlelight: the gold of the three-flame candle, the accent on the main card and buttons.
  gold: '#E6BC6C',
  goldLight: '#F0CB82',
  goldInk: '#7E5A1C', // gold text on parchment; passes 4.5:1
  goldOnDark: '#F3D9A4',
  onGold: '#1A1411',
} as const;

export const Fonts = {
  serif: 'Lora_400Regular',
  serifMedium: 'Lora_500Medium',
  serifItalic: 'Lora_400Regular_Italic',
  serifMediumItalic: 'Lora_500Medium_Italic',
  sans: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansBold: 'Inter_600SemiBold',
} as const;

export const Space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, huge: 32 } as const;
export const Radius = { sm: 12, md: 16, lg: 20, xl: 22, pill: 999 } as const;
