// Everything that makes a garden personal lives here.
// The film and the music share one clock, so the timings in main.js stay fixed.
export const GARDEN = {
  title: 'Planted for You',
  description: 'Someone planted a garden of lilies for you.',
  // Shown in the dark. Keep the first two under about 35 characters and the third under 60.
  opening: ['I planted something for you', 'One lily at a time', 'Come closer, and watch it bloom'],
  petals: 'for you', // written in tiny letters on every petal
  inscription: 'for you, always', // planted in white lilies beneath the portrait
  closing: 'Every one of them is for you',
  // Optional music you have the right to use, placed in public/. For example:
  // { name: 'song.m4a', from: 0, until: 90, back: 10 }
  // from: where the opening starts. until and back: where it loops. All in seconds.
  // The garden turns bright 9.8 s after `from`, and the music should lift at 26 s.
  song: null,
};
