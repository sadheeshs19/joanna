// King James Version (public domain).

export type Verse = { text: string; ref: string };

export const DAILY_VERSES: Verse[] = [
  { ref: 'Psalm 4:8', text: 'I will both lay me down in peace, and sleep: for thou, LORD, only makest me dwell in safety.' },
  { ref: 'Psalm 23:1', text: 'The LORD is my shepherd; I shall not want.' },
  { ref: 'Psalm 46:1', text: 'God is our refuge and strength, a very present help in trouble.' },
  { ref: 'Isaiah 41:10', text: 'Fear thou not; for I am with thee: be not dismayed; for I am thy God: I will strengthen thee; yea, I will help thee; yea, I will uphold thee with the right hand of my righteousness.' },
  { ref: 'Philippians 4:6', text: 'Be careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God.' },
  { ref: 'Philippians 4:7', text: 'And the peace of God, which passeth all understanding, shall keep your hearts and minds through Christ Jesus.' },
  { ref: 'Philippians 4:13', text: 'I can do all things through Christ which strengtheneth me.' },
  { ref: 'Matthew 11:28', text: 'Come unto me, all ye that labour and are heavy laden, and I will give you rest.' },
  { ref: 'John 14:27', text: 'Peace I leave with you, my peace I give unto you: not as the world giveth, give I unto you. Let not your heart be troubled, neither let it be afraid.' },
  { ref: 'Proverbs 3:5', text: 'Trust in the LORD with all thine heart; and lean not unto thine own understanding.' },
  { ref: 'Proverbs 3:6', text: 'In all thy ways acknowledge him, and he shall direct thy paths.' },
  { ref: 'Jeremiah 29:11', text: 'For I know the thoughts that I think toward you, saith the LORD, thoughts of peace, and not of evil, to give you an expected end.' },
  { ref: 'Romans 8:28', text: 'And we know that all things work together for good to them that love God, to them who are the called according to his purpose.' },
  { ref: 'Joshua 1:9', text: 'Have not I commanded thee? Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest.' },
  { ref: 'Psalm 121:2', text: 'My help cometh from the LORD, which made heaven and earth.' },
  { ref: 'Lamentations 3:22-23', text: "It is of the LORD's mercies that we are not consumed, because his compassions fail not. They are new every morning: great is thy faithfulness." },
  { ref: '1 Peter 5:7', text: 'Casting all your care upon him; for he careth for you.' },
  { ref: 'Psalm 34:18', text: 'The LORD is nigh unto them that are of a broken heart; and saveth such as be of a contrite spirit.' },
  { ref: 'Numbers 6:24-26', text: 'The LORD bless thee, and keep thee: The LORD make his face shine upon thee, and be gracious unto thee: The LORD lift up his countenance upon thee, and give thee peace.' },
  { ref: 'Psalm 118:24', text: 'This is the day which the LORD hath made; we will rejoice and be glad in it.' },
  { ref: 'Isaiah 40:31', text: 'But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.' },
  { ref: 'Psalm 91:11', text: 'For he shall give his angels charge over thee, to keep thee in all thy ways.' },
  { ref: 'Galatians 6:2', text: "Bear ye one another's burdens, and so fulfil the law of Christ." },
  { ref: 'Psalm 23:2', text: 'He maketh me to lie down in green pastures: he leadeth me beside the still waters.' },
  { ref: 'Matthew 6:34', text: 'Take therefore no thought for the morrow: for the morrow shall take thought for the things of itself. Sufficient unto the day is the evil thereof.' },
  { ref: '2 Timothy 1:7', text: 'For God hath not given us the spirit of fear; but of power, and of love, and of a sound mind.' },
  { ref: 'Psalm 30:5', text: 'Weeping may endure for a night, but joy cometh in the morning.' },
  { ref: 'Deuteronomy 31:6', text: 'Be strong and of a good courage, fear not, nor be afraid of them: for the LORD thy God, he it is that doth go with thee; he will not fail thee, nor forsake thee.' },
  { ref: '1 Thessalonians 5:16-18', text: 'Rejoice evermore. Pray without ceasing. In every thing give thanks: for this is the will of God in Christ Jesus concerning you.' },
  { ref: 'James 5:16', text: 'Confess your faults one to another, and pray one for another, that ye may be healed. The effectual fervent prayer of a righteous man availeth much.' },
];

/** The same verse all day, a new one each day. */
export function verseOfDay(date = new Date()): Verse {
  const start = new Date(date.getFullYear(), 0, 0);
  const day = Math.floor((date.getTime() - start.getTime()) / 86_400_000);
  return DAILY_VERSES[day % DAILY_VERSES.length];
}

/** A verse that fits a prayer request, for invite cards. */
export const INVITE_VERSE: Verse = DAILY_VERSES[4];

export type Passage = { id: string; title: string; verses: { n: number; text: string }[] };

// Starter passages. The full KJV can be bundled later from a public-domain source.
export const PASSAGES: Passage[] = [
  {
    id: 'psalm-23',
    title: 'Psalm 23',
    verses: [
      { n: 1, text: 'The LORD is my shepherd; I shall not want.' },
      { n: 2, text: 'He maketh me to lie down in green pastures: he leadeth me beside the still waters.' },
      { n: 3, text: "He restoreth my soul: he leadeth me in the paths of righteousness for his name's sake." },
      { n: 4, text: 'Yea, though I walk through the valley of the shadow of death, I will fear no evil: for thou art with me; thy rod and thy staff they comfort me.' },
      { n: 5, text: 'Thou preparest a table before me in the presence of mine enemies: thou anointest my head with oil; my cup runneth over.' },
      { n: 6, text: 'Surely goodness and mercy shall follow me all the days of my life: and I will dwell in the house of the LORD for ever.' },
    ],
  },
  {
    id: 'psalm-121',
    title: 'Psalm 121',
    verses: [
      { n: 1, text: 'I will lift up mine eyes unto the hills, from whence cometh my help.' },
      { n: 2, text: 'My help cometh from the LORD, which made heaven and earth.' },
      { n: 3, text: 'He will not suffer thy foot to be moved: he that keepeth thee will not slumber.' },
      { n: 4, text: 'Behold, he that keepeth Israel shall neither slumber nor sleep.' },
      { n: 5, text: 'The LORD is thy keeper: the LORD is thy shade upon thy right hand.' },
      { n: 6, text: 'The sun shall not smite thee by day, nor the moon by night.' },
      { n: 7, text: 'The LORD shall preserve thee from all evil: he shall preserve thy soul.' },
      { n: 8, text: 'The LORD shall preserve thy going out and thy coming in from this time forth, and even for evermore.' },
    ],
  },
  {
    id: 'matthew-6',
    title: "The Lord's Prayer · Matthew 6",
    verses: [
      { n: 9, text: 'After this manner therefore pray ye: Our Father which art in heaven, Hallowed be thy name.' },
      { n: 10, text: 'Thy kingdom come. Thy will be done in earth, as it is in heaven.' },
      { n: 11, text: 'Give us this day our daily bread.' },
      { n: 12, text: 'And forgive us our debts, as we forgive our debtors.' },
      { n: 13, text: 'And lead us not into temptation, but deliver us from evil: For thine is the kingdom, and the power, and the glory, for ever. Amen.' },
    ],
  },
];
