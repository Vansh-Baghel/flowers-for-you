// Everything that makes a garden personal lives here.
// The film and the music share one clock, so the timings in main.js stay fixed.
export const GARDEN = {
  title: 'Planted for You',
  description: 'A portrait planted in lilies, with a name on every petal.',
  // Shown in the dark. Keep the first two under about 35 characters and the third under 60.
  opening: ['This is a garden of lilies', 'Every petal has a name on it', 'Together, the lilies make a portrait'],
  petals: 'Travis Kelce', // written in tiny letters on every petal
  inscription: 'Travis, always', // planted in white lilies beneath the portrait
  closing: 'Zoom in to read the name on each one',
  // Optional music you have the right to use, placed in public/. The simplest form is
  // { name: 'my-song.mp3', from: 0 }
  // from: where the opening starts. until and back: where it loops. All in seconds.
  // The garden turns bright 9.8 s after `from`, and the music should lift at 26 s.
  song: { name: 'love-story.m4a', from: 172, until: 233.7, back: 32 },
};
