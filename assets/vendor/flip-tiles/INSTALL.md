# Install Flip Tiles for Vanilla

Keep this extracted asset folder intact so relative runtime, media, and dependency paths continue to resolve.
The surrounding Example website HTML, CSS and JavaScript are not included.

Read `README.md` and `CUSTOMIZATION.md` for the asset's supported options, required host markup or content props, sizing, fallbacks, and lifecycle.

## Your images

Downloads include no images from the storefront preview, whether defaults, uploads or library choices. Essential model and support resources remain included.

Every image slot has its own placeholder file in `images/`, labelled with the slot's name and recommended size. A customized download contains `flip-tiles.options.js` beside `delivery-manifest.json`, and `YOUR-SETTINGS.md`. Import the options file's default export as the runtime or adapter options: it points each slot at its placeholder, so the item works as installed.

Replace an image in either of two ways:

- Save your image over the slot's placeholder file, keeping its file name and format.
- Or change the slot's path in `flip-tiles.options.js` to your own image.

An image path is one of:

- a project path that starts with `./`, `../` or `/`, kept as written. `/images/hero.jpg` is served from your site's public folder; `./` and `../` resolve against the page that shows the item;
- an `http:` or `https:` URL without a user name or password;
- a JPEG, PNG or WebP data URL of at most 2,000,000 characters.

Paths and URLs are limited to 2,048 characters and cannot contain spaces (write `%20`), `<`, `>`, `\` or control characters. Protocol-relative (`//`) and other kinds of URL are refused: the slot then shows its built-in placeholder and the browser console shows a warning.

This item uploads its images to WebGL or reads them from a canvas, so an image on another domain must be served with an `Access-Control-Allow-Origin` header; without one, the image does not load.

For slots with an alt-text setting, describe the new image there, in `saved.values` of the options file.

| Slot | Placeholder file | Recommended size | Image key | Alt-text key | From another domain |
| --- | --- | --- | --- | --- | --- |
| Foreground image | `images/foreground-image.png` | 1448 × 1086 px (4:3) | `media.foregroundUrl` | `media.foregroundAlt` | Needs CORS |
| Background image | `images/background-image.png` | 1448 × 1086 px (4:3) | `media.backgroundUrl` | `media.backgroundAlt` | Needs CORS |

Without the options file, the configuration defaults show the generic placeholders `demo/media/coastal-studio.jpg`, `demo/media/concrete-sanctuary.jpg`, `demo/media/misty-forest-gathering-bw.png`, `demo/media/misty-forest-gathering-color.png`. See `src/configuration.js` and `CUSTOMIZATION.md` for the image fields.

## Vanilla setup

Load `src/styles.css` once, then import the canonical mount function from `src/flip-tiles.js`:

```js
import { mountFlipTiles } from "./src/flip-tiles.js";
import options from "./flip-tiles.options.js";

const root = document.querySelector("[data-asset]");
const controller = mountFlipTiles(root, options);

// Later: controller.update(nextOptions);
// Teardown: controller.destroy();
```

Use a stylesheet import or a `<link>` that points to `src/styles.css`.

## Package boundary

Read `WEBSITE-USE.md` for permission to use, modify and reuse this item and its bundled media in personal, commercial and client websites.
Bundled third-party software remains under its own license; retain the applicable notices and license files. See `THIRD_PARTY_NOTICES.md`. Declared local runtime dependencies and media remain in their original relative paths.

