# Flip Tiles

These settings belong to this downloaded package.

Import options from ./flip-tiles.options.js and pass them to the asset as described in INSTALL.md. The options file is already beside delivery-manifest.json. The surrounding Example website is not included.

## Your images

Preview images are not included. Each image slot shows its own placeholder file from `images/`, as `flip-tiles.options.js` sets. To use your own image, save it over the placeholder, keeping the file name and format, or change the slot's path in the options file, for example to `/images/hero.jpg` served from your site's public folder. INSTALL.md lists the accepted image paths. For slots with an alt-text setting, describe the image there, in `saved.values` of the options file.

A slot marked Needs CORS uploads its image to WebGL or reads it from a canvas: an image on another domain must be served with an `Access-Control-Allow-Origin` header.

| Slot | Placeholder file | Recommended size | Image key | Alt text | From another domain |
| --- | --- | --- | --- | --- | --- |
| Foreground image | `images/foreground-image.png` | 1448 × 1086 px (4:3) | `media.foregroundUrl` | `media.foregroundAlt`: describe your image | Needs CORS |
| Background image | `images/background-image.png` | 1448 × 1086 px (4:3) | `media.backgroundUrl` | `media.backgroundAlt`: describe your image | Needs CORS |
