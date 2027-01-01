# Planted for You

A portrait planted in tens of thousands of lilies, drawn live in the browser with Three.js.

The page opens in the dark with three short messages. Then it turns bright, and a short film begins inside a single lily whose petals are made of tiny words. It pulls back across a sunny garden until the flowers form a picture. After that, the visitor can explore.

## Run it

```
npm install
npm run dev
```

## Make it yours

Edit `src/config.js` to change the title, link description, opening messages, petal words, inscription, closing line and music.

The sample picture is a generated heart. `npm run sample` rebuilds it. Turning a photo into a portrait in the browser is planned and not included yet.

No music is included, and the garden is silent without it. Only add music you have the right to use.

## Controls

- Scroll or pinch to zoom. Zooming back out returns to the whole picture.
- Drag to move. Twist two fingers, or right-drag, to turn.
- Arrow keys move, + and - zoom, Escape returns to the picture, and R replays the film.
- Visitors who prefer reduced motion get a shorter, gentler opening.

## Export a video

With the dev server running, open `/?export` and wait for the tab title to say "export done". Then run `npm run video`, which needs ffmpeg. The video is silent.

## Privacy

Photos, music and video files are ignored by Git. A `portrait.json` made from a photo is still a recognisable picture of that person, so don't commit one without their permission.
