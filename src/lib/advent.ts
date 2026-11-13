// "24 Nights to Christmas": 1 to 24 December. The server shapes each night's prayer around the
// night's theme; the app shows the night, its theme and a key verse (KJV).
import { nightKey } from './api';

export type AdventNight = { night: number; theme: string; ref: string; text: string };

const NIGHTS: Omit<AdventNight, 'night'>[] = [
  { theme: "Hope", ref: "Isaiah 9:2", text: "The people that walked in darkness have seen a great light: they that dwell in the land of the shadow of death, upon them hath the light shined." },
  { theme: "Waiting", ref: "Isaiah 40:31", text: "But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint." },
  { theme: "Hope", ref: "Romans 15:13", text: "Now the God of hope fill you with all joy and peace in believing, that ye may abound in hope, through the power of the Holy Ghost." },
  { theme: "Waiting", ref: "Psalm 130:5", text: "I wait for the LORD, my soul doth wait, and in his word do I hope." },
  { theme: "Promise", ref: "Isaiah 7:14", text: "Therefore the Lord himself shall give you a sign; Behold, a virgin shall conceive, and bear a son, and shall call his name Immanuel." },
  { theme: "Small beginnings", ref: "Micah 5:2", text: "But thou, Beth-lehem Ephratah, though thou be little among the thousands of Judah, yet out of thee shall he come forth unto me that is to be ruler in Israel; whose goings forth have been from of old, from everlasting." },
  { theme: "Light", ref: "John 1:5", text: "And the light shineth in darkness; and the darkness comprehended it not." },
  { theme: "Peace", ref: "Isaiah 9:6", text: "For unto us a child is born, unto us a son is given: and the government shall be upon his shoulder: and his name shall be called Wonderful, Counsellor, The mighty God, The everlasting Father, The Prince of Peace." },
  { theme: "Peace", ref: "John 14:27", text: "Peace I leave with you, my peace I give unto you: not as the world giveth, give I unto you. Let not your heart be troubled, neither let it be afraid." },
  { theme: "Peace", ref: "Philippians 4:7", text: "And the peace of God, which passeth all understanding, shall keep your hearts and minds through Christ Jesus." },
  { theme: "Trust", ref: "Isaiah 26:3", text: "Thou wilt keep him in perfect peace, whose mind is stayed on thee: because he trusteth in thee." },
  { theme: "Saying yes", ref: "Luke 1:38", text: "And Mary said, Behold the handmaid of the Lord; be it unto me according to thy word. And the angel departed from her." },
  { theme: "Faithfulness", ref: "Matthew 1:21", text: "And she shall bring forth a son, and thou shalt call his name JESUS: for he shall save his people from their sins." },
  { theme: "Friendship", ref: "Luke 1:45", text: "And blessed is she that believed: for there shall be a performance of those things which were told her from the Lord." },
  { theme: "Joy", ref: "Luke 1:46-47", text: "And Mary said, My soul doth magnify the Lord. And my spirit hath rejoiced in God my Saviour." },
  { theme: "Joy", ref: "Zephaniah 3:17", text: "The LORD thy God in the midst of thee is mighty; he will save, he will rejoice over thee with joy; he will rest in his love, he will joy over thee with singing." },
  { theme: "Strength", ref: "Nehemiah 8:10", text: "Then he said unto them, Go your way, eat the fat, and drink the sweet, and send portions unto them for whom nothing is prepared: for this day is holy unto our Lord: neither be ye sorry; for the joy of the LORD is your strength." },
  { theme: "Dawn", ref: "Luke 1:79", text: "To give light to them that sit in darkness and in the shadow of death, to guide our feet into the way of peace." },
  { theme: "Joy", ref: "Psalm 16:11", text: "Thou wilt shew me the path of life: in thy presence is fulness of joy; at thy right hand there are pleasures for evermore." },
  { theme: "The journey", ref: "Luke 2:4", text: "And Joseph also went up from Galilee, out of the city of Nazareth, into Judaea, unto the city of David, which is called Bethlehem; (because he was of the house and lineage of David:)" },
  { theme: "Welcome", ref: "Luke 2:7", text: "And she brought forth her firstborn son, and wrapped him in swaddling clothes, and laid him in a manger; because there was no room for them in the inn." },
  { theme: "Love", ref: "John 3:16", text: "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life." },
  { theme: "Love", ref: "1 John 4:9", text: "In this was manifested the love of God toward us, because that God sent his only begotten Son into the world, that we might live through him." },
  { theme: "Christmas Eve", ref: "Luke 2:10-11", text: "And the angel said unto them, Fear not: for, behold, I bring you good tidings of great joy, which shall be to all people. For unto you is born this day in the city of David a Saviour, which is Christ the Lord." },
];

/** Tonight's Advent night (1 to 24), or null outside 1 to 24 December. Uses the same night as the prayer. */
export function adventTonight(day = nightKey()): AdventNight | null {
  const [, m, d] = day.split('-').map(Number);
  if (m !== 12 || d < 1 || d > 24) return null;
  return { night: d, ...NIGHTS[d - 1] };
}

/** Days until it starts, shown from 20 November; null at other times. */
export function adventStartsIn(day = nightKey()): number | null {
  const [y, m, d] = day.split('-').map(Number);
  if (m !== 11 || d < 20) return null;
  return Math.round((Date.UTC(y, 11, 1) - Date.UTC(y, 10, d)) / 86400000);
}
