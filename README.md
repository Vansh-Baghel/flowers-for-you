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
- **Music (optional):** put your song in the `public` folder, then change the `song` line in `src/config.js` to `song: { name: 'my-song.mp3', from: 0 },`.

## Share it

Anyone with the link can see the portrait and download any song in the build, so only publish photos and music you have permission to share.

**Quickest:** run `npm run build`, then drag the new `dist` folder onto [Netlify Drop](https://app.netlify.com/drop) to get a link.

### Host it on Cloudflare Pages

You need a free [Cloudflare account](https://dash.cloudflare.com/sign-up). Run these from the project folder, and replace `my-garden` with your own name, which becomes the web address.

1. Log in. Your browser opens; click **Allow**.

   ```
   npx wrangler login
   ```

2. Create the project. You only do this once.

   ```
   npx wrangler pages project create my-garden --production-branch main --force
   ```

   `--force` keeps the project on Pages, because Wrangler may otherwise set it up on Cloudflare Workers.

3. Build the garden.

   ```
   npm run build
   ```

   The build copies everything in `public`, including songs. Delete any music you can't share from `dist` before the next step. The garden plays silently without it.

4. Upload it.

   ```
   npx wrangler pages deploy dist --project-name my-garden --branch main
   ```

Your garden will be at `https://my-garden.pages.dev`, or a similar address if that name is taken. To update it, repeat steps 3 and 4. To take it down, run `npx wrangler pages project delete my-garden`.

Search engines are asked not to list the page, but it has no password.

## Look around

Scroll or pinch to zoom, and drag to move. Press Escape to go back to the portrait, or R to replay.

## Licence

The code is under the [MIT licence](LICENSE). It doesn't cover the sample portrait or any music. This is an unofficial example, not endorsed by anyone shown or named in it. Run `npm run sample` to replace the portrait with a heart.
