# Flip Tiles

A standalone asset. Turn a photograph into a wave of three-dimensional tiles. Each tile rotates in perspective to uncover its reverse image.

## Install

Serve the package over HTTP. Import `mountFlipTiles` from `./src/flip-tiles.js` and load `./src/styles.css`. Give the host an explicit width and height for Fit container, or set Custom dimensions for an auto-height page, then mount:

```js
import { mountFlipTiles } from './src/flip-tiles.js';
const effect = mountFlipTiles(document.querySelector('#reveal'));
await effect.ready();
effect.centerReveal();
// On host teardown:
effect.destroy();
```

React and Next.js use the included `adapters/react/FlipTiles.js` client component with an immutable `options` object and an optional `onReady` callback. `ref.current.ready()` waits for images and renderer readiness. Its stable handle exposes `getState`, `revealAt`, `centerReveal` and `reset`. Ordinary host props, including styles and accessible names, are forwarded. Mount inside a sized wrapper or choose Custom dimensions; destroy cancels frames and releases renderer resources. React/Next are supplied by the host, not bundled.

## Interaction and lifecycle

Pointer movement, touch dragging in Interact mode, arrow keys and Enter reveal the second image; C restores the surface. Scroll the page preserves native touch gestures without flips. Reduced motion removes propagation delays and shortens the rotation. Image descriptions remain accessible. `update(options)` preserves the instance and merges media settings; `ready()` reports asynchronous image errors. `getState()` reports readiness and revealed coverage. `reset()` restores the foreground. `destroy()` disconnects observers/listeners, cancels frames, releases buffers and restores the host. This asset has one fixed effect; no mode picker or Sphere renderer is included.

The supplied `demo/` is a distinct demonstration website. Surrounding branding, editorial text and navigation are Example context, excluded from the reusable runtime and hidden in Asset only. The downloadable product is the image interaction, not the demonstration website. See CUSTOMIZATION.md and THIRD_PARTY_NOTICES.md for settings and dependency/media boundaries.

## Arrival and Example

The optional `entrance` setting assembles the tiles once after image readiness. `startEntrance()` replays it; pointer/keyboard interaction settles the entrance immediately. Reduced motion skips it. React/Next expose the same method on their stable ref. Folio is a full-page editorial demonstration, excluded from component delivery. Preview images are replaced by placeholders in every download.
