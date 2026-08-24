# AVM Interiors — website

Static site (plain HTML + Tailwind CSS v4 + vanilla JS). No framework, no server,
no build step needed to view it — only to regenerate the stylesheet.

- **Phone** +91 88482 81875
- **Email** avm.electromechanical@gmail.com
- **Instagram** [@avm.electromechanical](https://www.instagram.com/avm.electromechanical/)
- **Address** TC 10/976, S N Nagar, Mannanthala, Trivandrum, Kerala 695015

## Pages

| File | Page |
| --- | --- |
| `index.html` | Home — scroll-driven 0% → 100% interior transformation |
| `about.html` | About Us |
| `our-work.html` | Our Work — services + 360° tours |
| `contact.html` | Contact Us |
| `tour.html?p=<tour>` | 360° tour viewer (`residential-lounge`, `restaurant-cafe`, `heritage-hall`) |

## Running it

```bash
npm install          # once, only needed to rebuild the CSS
npm run serve        # http://localhost:4173 — serves the project folder
npm run serve:dist   # http://localhost:4173 — serves only dist/, like a real host
```

## Publishing

`npm run dist` assembles `dist/` with only the files that belong on a web server
(the five pages, `assets/`, `robots.txt`, `sitemap.xml`). `node_modules/`, `src/`
and `scripts/` are deliberately left out.

```bash
npm run dist         # -> dist/  (~13 MB, 43 files)
```

Upload the contents of `dist/` to any static host — Vercel, Cloudflare Pages,
Netlify, GitHub Pages, or plain cPanel hosting.

The full deploy pipeline is `npm run build && npm run dist`: Tailwind regenerates
the stylesheet, then `dist/` is assembled. Both steps are Node-only, so no Python
is needed on a build server.

### Vercel

`vercel.json` already sets this up — import the repo and it deploys as is:

```json
"buildCommand": "npm run build && npm run dist",
"outputDirectory": "dist"
```

Without that config Vercel fails with *No Output Directory named "public" found*,
because the site is not in a `public/` folder. If you configure the project from
the dashboard instead of `vercel.json`, set the framework preset to **Other**,
the build command to `npm run build && npm run dist`, and the output directory to
`dist`.

### Cloudflare Pages (permanent)

```bash
npx wrangler pages deploy dist --project-name avm-interiors
```

The first run opens a browser to log in to Cloudflare, then creates the project
and returns a `*.pages.dev` URL. Add a custom domain from the Cloudflare
dashboard under Workers & Pages → your project → Custom domains.

### Cloudflare Tunnel (temporary share link)

To put the local server on a public HTTPS URL without deploying — handy for
showing a client work in progress:

```bash
npm run serve:dist                                   # terminal 1
cloudflared tunnel --url http://localhost:4173       # terminal 2
```

`cloudflared` prints a `*.trycloudflare.com` address. It lives only as long as
both commands are running, and it has no uptime guarantee — use Pages for
anything permanent. Serve `dist/`, not the project folder, so the tunnel does not
expose `node_modules/` and the source files.

### Before going live

Replace the placeholder domain `www.avminteriors.in` in `robots.txt` and
`sitemap.xml` with the real one.

## Rebuilding the stylesheet

`assets/css/site.css` is generated from `src/input.css` by Tailwind. Re-run it
after editing any HTML class names:

```bash
npm run build        # one-off, minified
npm run dev          # watch mode while editing
```

`src/input.css` holds the colour tokens (light + dark), fonts and keyframes.
Change the gold there and it changes everywhere.

## Replacing the images

Every photo lives in `assets/img/` with a fixed filename. Drop your own file over
the top, keep the name, and the site picks it up — no code changes.

| File | Where it appears |
| --- | --- |
| `stage-0.jpg` … `stage-100.jpg` | Home hero. Five frames of one space at 0 / 25 / 50 / 75 / 100% completion |
| `about-hero.jpg`, `about-hero-2/3/4.jpg` | About hero slideshow (4 slides, 5.5s each) |
| `about-who.jpg`, `about-client.jpg`, `about-closing.jpg` | About body + closing band |
| `work-hero.jpg` | Our Work hero |
| `work-planning.jpg`, `work-interior.jpg`, `work-3d.jpg`, `work-valuers.jpg`, `work-landscape.jpg` | The five service cards |
| `tour-*.jpg` | Tour cards on Our Work |
| `pano/*.jpg` | 360° tour panoramas (equirectangular, 2:1) |

Use roughly 1600px wide, JPEG quality ~80. Landscape crops throughout.

**The home hero works best with five photos of one of your own projects**, shot
from the same spot as it progressed from bare shell to finished interior. That is
the whole point of the animation, and it is far stronger than stock photography.

### Logo

`assets/logo.svg` (dark backgrounds) and `assets/logo-light.svg` (light
backgrounds) are a redrawn version of the AVM monogram. To use the original
artwork, save it as `assets/logo.png` and `assets/logo-light.png`, then swap the
`src` in the header and footer of each HTML file (2 places per page).

### 360° tours

`assets/js/tour.js` holds the tour data at the top: locations, captions, panorama
paths and hotspot positions. Hotspot `yaw` is degrees left/right of the starting
view (0 = straight ahead, positive = right); `pitch` is degrees up/down.

The viewer takes any equirectangular 2:1 panorama, so 360° renders out of
SketchUp / 3ds Max / Lumion drop straight in. A location can also carry a
separate `night:` panorama, which is used when the Night control is on; without
one, the night and lights-off looks are simulated in the shader.

## Contact form

There is no backend. Submitting composes the enquiry and opens WhatsApp to
+91 88482 81875 with the message prefilled. The number and address are set on the
`<form>` element in `contact.html`:

```html
<form data-enquiry-form data-whatsapp="918848281875" data-email="avm.electromechanical@gmail.com">
```

If you would rather receive enquiries as email, a form service such as Formspree
or Netlify Forms can be wired into the same markup.

## Helper scripts

- `node scripts/build-dist.mjs` — assembles `dist/` (via `npm run dist`).
- `python3 scripts/check_links.py` — checks every local `src`/`href` resolves.
- `python3 scripts/fetch_assets.py` — re-downloads and re-processes the current
  placeholder imagery (needs Python with Pillow). Local maintenance only; not
  part of the deploy.

## Image credits

The placeholder photography is public domain (CC0) from rawpixel.com, and the
360° panoramas are CC0 from polyhaven.com. No attribution is required and
commercial use is permitted — but replace them with real AVM Interiors project
photography when you can.
