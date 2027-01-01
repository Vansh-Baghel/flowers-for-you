import { mkdirSync, createWriteStream } from 'node:fs';
import { basename } from 'node:path';
import { GARDEN } from './src/config.js';

const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export default {
  base: './', // works from any address or sub-folder
  server: { watch: { ignored: ['**/public/portrait.json', '**/out/**'] } }, // saving a portrait shouldn't reload the page
  plugins: [{
    // Link previews don't run JavaScript, so the page's details are written into the HTML.
    name: 'garden-details',
    transformIndexHtml: { order: 'pre', handler: (html) => html.replace(/%(TITLE|DESCRIPTION|INSCRIPTION)%/g, (_, k) => escape(GARDEN[k.toLowerCase()])) },
  }, {
    // Local only: where photo.html saves a portrait and ?export saves its frames.
    name: 'save-frames',
    configureServer(server) {
      // photo.html saves the planted portrait here. Other websites can't.
      server.middlewares.use('/__plant', (req, res) => {
        if (req.method !== 'POST' || req.headers['sec-fetch-site'] !== 'same-origin') { res.statusCode = 403; return res.end(); }
        req.pipe(createWriteStream('public/portrait.json')).on('finish', () => res.end('ok'));
      });
      server.middlewares.use('/__save', (req, res) => {
        mkdirSync('out/frames', { recursive: true });
        const name = basename(new URL(req.url, 'http://x').searchParams.get('name'));
        req.pipe(createWriteStream(`out/frames/${name}`)).on('finish', () => res.end('ok'));
      });
    },
  }],
};
