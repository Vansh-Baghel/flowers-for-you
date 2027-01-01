# Planted for You

Turn a photo into a garden of lilies, with a name written on every petal.

![The garden opening, then zooming in to the names on the petals](docs/demo.gif)

## Try it

1. Install [Node.js](https://nodejs.org) (choose the LTS version).
2. On this page, click **Code**, then **Download ZIP**, and unzip it.
3. Open Terminal (Mac) or Command Prompt (Windows). Type `cd` and a space, drag the unzipped folder in, and press Enter.
4. Run these, one at a time:

```
npm install
npm run dev
```

The garden opens in your browser. Keep the terminal window open while you use it.

## Make it yours

- **Photo:** with the garden running, open [localhost:5173/photo.html](http://localhost:5173/photo.html). Choose a photo, line up the face and press **Plant it**. Your garden opens with the new portrait.
- **Names and messages:** open `src/config.js` in any text editor, change the words inside the quotes and save.
- **Music (optional):** no song is included. Put yours in the `public` folder, then change the `song` line in `src/config.js` to `song: { name: 'my-song.mp3', from: 0 },`.

## Share it

Run `npm run build`, then drag the new `dist` folder onto [Netlify Drop](https://app.netlify.com/drop) to get a link.

Anyone with the link can see the portrait and download the song, so only use photos and music you have permission to share.

## Look around

Scroll or pinch to zoom, and drag to move. Press Escape to go back to the portrait, or R to replay.

## Licence

The code is under the [MIT licence](LICENSE). It doesn't cover the sample portrait or any music. This is an unofficial example, not endorsed by anyone shown or named in it. Run `npm run sample` to replace the portrait with a heart.
