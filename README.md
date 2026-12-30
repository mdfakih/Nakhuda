# Nakhuda and Associates

Website of Nakhuda and Associates, architects in Bhiwandi, Maharashtra. Static files, no server code, no database, no runtime dependencies.

## Run it

```sh
npm ci
npm run dev               # work on it
npm run build             # writes dist/
npm run preview           # serves dist/ on port 4173 with the real security headers
npm run preview:complete  # the same site with made-up contact details, on port 4174
```

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests |
| `npm run test:coverage` | Unit tests with the 80% coverage floor |
| `npm run test:e2e` | Browser tests in Chrome, as desktop and phone, then a speed test on its own |
| `npm run typecheck` | TypeScript, strict |
| `npm run preflight` | Lists what is still missing before launch |
| `npm run release` | Preflight, checks, then build. Fails while anything is missing |
| `npm run build:host` | What Vercel and Netlify run: a preview with sample details, or the release once the site is live |
| `npm run data` | Rebuilds the map, the engraved word and the font files |
| `npm run drawings` | Rebuilds the drawings in `data/drawings/` and `public/drawings/` |
| `npm run pictures` | Renders the stage sheets, the still map and the sharing picture with the installed Chrome. Run it after `data` or `drawings` |

To test Firefox and Safari's engine as well, run `npx playwright install firefox webkit` once, then set `ALL_BROWSERS=1` for `npm run test:e2e`.

## Two designs

This branch, `classic`, holds a second design for the practice to compare with the moving one. Hosts that build this branch publish the classic design. `main` publishes the moving one.

| | Moving design | Classic design |
| --- | --- | --- |
| Pages | `index.html` and the folders beside it | `classic/` |
| Look | Bhiwandi's streets on a canvas, in four chart colours | Plain pages in black and dark red, set in Besley |
| Work on it | `npm run dev` | `npm run classic` |
| Browser tests | `npm run test:e2e` | `npm run classic:test` |
| Release | `npm run release` | `npm run release:classic` |

Both read the same facts from `src/content/practice.json`, and share the contact form, the security headers and the unit tests. The word after `build-host.mjs` in the script `build:host` of `package.json` decides which design a host publishes: `classic` or `moving`.

The classic site has no motion and stores nothing. Its drawings come from the same generators as the other design, printed in two inks:

- `npm run classic:drawings` draws the street on the cover and the two projects, and reprints the condition diagrams.
- `npm run classic:fonts` cuts the font files down to the letters in use.
- `npm run classic:pictures` renders the stage sheets, icons and the sharing picture with the installed Chrome. Run it last. `npm run classic:pictures -- share icons` makes only those.

The colours are in `scripts/classic/inks.mjs` and `classic/styles/tokens.css`, and a test checks that they agree. The project drawings show one window for each unit on the register. They are not likenesses, and every page that shows them says so.

## Where facts live

`src/content/practice.json` holds every fact about the practice: registration number, phone, email, address, web address, and whether each project has been confirmed. Pages read it at build time. An empty fact is left out of the page.

- `null` means "not supplied yet", and `npm run preflight` reports it.
- `false` in `whatsapp` or `hours` means "we choose not to publish this".
- Set `confirmedByPractice` and `copyApprovedByPractice` to `true` only when the practice has said so.
- `stage` is `preview` until then. It is the last thing to change, to `live`.

While anything is open, `npm run build` makes a draft: it works in full, and asks search engines not to list it.

In a page or partial, use `{{practice.name}}`, `<!-- @include header -->`, and `<!-- @if practice.email --> … <!-- @endif -->` or `@unless`. A wrong key stops the build. Values are escaped for HTML, or for JSON inside a `<script>`.

### The preview

At the stage `preview`, `npm run build:host` fills open facts with samples from `scripts/build-host.mjs`, such as +91 00000 00000. A fact that you enter in `practice.json` replaces its sample, and one that looks wrong stops the build. No page calls itself a preview. The footer names the details that are samples, and search engines are asked not to list the site. The address is still public. To keep it private on Vercel, set Deployment Protection to "All Deployments".

To see the preview on your own computer, run `npm run build:host`, then `npm run preview`.

## Go live

1. Fill in `src/content/practice.json` with facts from the practice, and set `stage` to `live`.
2. Run `npm run release`, then `npm run test:e2e`.
3. Push, if a host builds the site for you. Otherwise upload everything in `dist/`, including the hidden `.htaccess` file and `.well-known` folder.
4. Open the site over https and check the headers at [securityheaders.com](https://securityheaders.com). On Apache or LiteSpeed hosting, also check that the home page answers with `Cache-Control: no-cache`.

If a host builds the site for you, it must run `npm run build:host` and publish `dist`. Vercel and Netlify read that from `vercel.json` and `netlify.toml`. In Cloudflare Pages, enter it by hand, and switch off Email Address Obfuscation, Rocket Loader and Web Analytics for the domain: they add scripts that the security policy blocks and the privacy page rules out.

Headers are written once, in `build/security.ts`. The build turns them into `_headers` for Netlify or Cloudflare Pages, `.htaccess` for Apache hosting, and `vercel.json` for Vercel. On any other host, copy the values across.

Rebuild and upload at least every nine months: `security.txt` carries an expiry date.

## How the home page works

`index.html` is a complete page on its own. `public/boot.js` decides before the first paint whether a visitor gets it as it is, or in motion:

| Visitor | Page |
| --- | --- |
| A current browser in a window at least 600 px high, or 480 px if it is also 340 px wide | in motion |
| Prefers reduced motion, saves data, is on a 2G line, uses high contrast colours or an electronic paper screen, or has a device with 1 GB of memory | still, with a "Play motion" button where motion would work |
| A device that was too slow earlier in the same tab | still, with the button |
| A phone held sideways | still until it is upright |
| An older browser, no scripts, or a script that failed or took more than ten seconds | still |

A choice made with the button is remembered and wins over the rest.

In motion, `src/voyage.ts` starts `src/motion/stage.ts`, which runs one loop:

1. `scenes.ts` turns the scroll position into progress through each scene, and moves the text.
2. `score.ts` turns progress into one `Frame`: which drawings to blend, the camera, the light.
3. `src/gl/renderer.ts` draws the frame.

The same 32,768 line segments make every drawing. `src/forms/` places them: each street of the town has its own part in the word, the vessel, the vault and the buildings. The road filter follows [city-roads](https://github.com/anvaka/city-roads) by Andrei Kashcha, applied to OpenStreetMap data by `scripts/build-city.mjs`.

To retime a scene, change its keys in `score.ts` and its height in `src/styles/voyage.css`.

### Screen sizes

There are two layouts: text beside the drawing on wide windows, and text below it on all others. `src/motion/room.ts` measures the text and gives the drawing the room that is left. After changing text or styles, run `npm run test:e2e -- sizes`. It opens 21 window sizes, from a feature phone to 4K, and reports text that is cut off, overlaps or is covered.

### Slow lines and weak devices

- On a phone the first screen takes about 220 KB in motion and 170 KB still, and the rest of the page about 190 KB more. Text shows first, and can be scrolled and read while the drawings are on their way.
- `build/early.ts` lists the drawing code and the map in the page, so `boot.js` can ask for them at once and not one after the other.
- The map is stored as whole streets in small steps (`scripts/lib/packing.mjs` writes it, `src/forms/packed.ts` reads it) and is cut into segments in a worker.
- `src/motion/pace.ts` watches how long frames take. It lowers the number of pixels. It gives them back if that does not help, and once if the device has then been on time for five seconds, because it may only have been busy. It returns to the still page if the device is out of its depth.
- Pictures come as AVIF in several widths, with PNG for browsers that do not know it. For phones, `sizes` in `index.html` names a little less than the real width. A screen with three dots to a pixel then takes the 1024 px file, which is sharp enough, and not the 1448 px one.

### Older browsers

Scripts are built for browsers of 2022 and later. Styles reach back to 2018: the build rewrites newer syntax, and `src/styles/older.css` holds what it cannot. `boot.js` is written in old JavaScript, because it is what notices that the rest cannot run.

### Colours

The "Colours" button in the header opens eight ready-made themes and a picker for each of the four base colours: land, water, ink and mark. What a visitor chooses shows only in their own browser.

- `src/theme/presets.ts` holds the ready-made themes. Add one there, and the tests check that it can be read.
- `src/theme/palette.ts` mixes every other colour from the four, and makes text, water and accent lighter or darker until they pass WCAG AA. The background always stays as picked. For the few moments of dusk on the moving page, when the ground crosses from light to dark, it picks the best point for text to change colour, and text is as clear there as it can be.
- `src/theme/store.ts` hands the result to the style sheets as custom properties, to the canvas, and to `localStorage`. `public/theme.js` puts it on before the first paint.
- The still map and the drawings are pictures in the original inks. `src/theme/recolour.ts` works out the colour matrix that prints them in others.

To make another theme the site's own, write its four colours into `CHART_PICKS`, what they mix into `CHART` and `src/styles/tokens.css`, and the new land colour into `partials/head.html` and `public/site.webmanifest`. Then change the inks in `scripts/drawings/` and `scripts/build-pictures.mjs`, and run `npm run drawings` and `npm run pictures`.

## Rules for the text

An architect in India may not advertise. Before changing any copy, read [docs/COMPLIANCE.md](docs/COMPLIANCE.md).

## Licences

Streets, typefaces and one piece of code come from others: see [THIRD-PARTY.md](THIRD-PARTY.md).
