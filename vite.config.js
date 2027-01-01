import { mkdirSync, createWriteStream } from 'node:fs';
import { basename } from 'node:path';
import { GARDEN } from './src/config.js';

const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export default {
  base: './', // works from any address or sub-folder
  plugins: [{
    // Link previews don't run JavaScript, so the page's details are written into the HTML.
    name: 'garden-details',
    transformIndexHtml: { order: 'pre', handler: (html) => html.replace(/%(TITLE|DESCRIPTION|INSCRIPTION)%/g, (_, k) => escape(GARDEN[k.toLowerCase()])) },
  }, {
    // Local-only frame sink used by ?export to build a video.
    name: 'save-frames',
    configureServer(server) {
      server.middlewares.use('/__save', (req, res) => {
        mkdirSync('out/frames', { recursive: true });
        const name = basename(new URL(req.url, 'http://x').searchParams.get('name'));
        req.pipe(createWriteStream(`out/frames/${name}`)).on('finish', () => res.end('ok'));
      });
    },
  }],
};
