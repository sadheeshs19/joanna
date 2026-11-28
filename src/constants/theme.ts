// Joanna's look: warm parchment by day, deep night blue for prayer.

export const Colors = {
  parchment: '#F3ECE2',
  paper: '#FBF7F1',
  sand: '#E8DCCB',
  border: '#E4D6C2',
  borderStrong: '#D9C7AE',
  ink: '#3B2A1A',
  inkSoft: '#5A4632',
  brown: '#6E5233', // secondary text; passes 4.5:1 on parchment
  night: '#2E3550',
  nightDeep: '#232942',
  nightRaised: '#3A4263',
  nightBorder: '#3F4870',
  moon: '#F4F1EA',
  moonSoft: '#B9C0DE',
  moonMuted: '#DCE0F0',
  selectedBg: '#E4E7F3',
  answeredBg: '#DFEBD9',
  answeredInk: '#2F5130',
  danger: '#8C2F2F',
  // Candlelight: the gold of the three-flame candle, the accent on the main card and buttons.
  gold: '#E6BC6C',
  goldLight: '#F0CB82',
  goldInk: '#7E5A1C', // gold text on parchment; passes 4.5:1
  goldOnDark: '#F3D9A4',
  onGold: '#1C2140',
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
