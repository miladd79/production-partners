// Customized Flip Tiles. Use with package 0.1.0-prototype.2.
import { configurationContract as contract } from "./src/configuration.js";

// Image slots. Preview images are not included: each slot shows its own
// placeholder from ./images/ until you replace it. Save your image over the
// placeholder, keeping its file name and format, or change the path below to
// your own image: a project path such as "/images/hero.jpg" served from your
// site's public folder, or an http(s) URL. INSTALL.md lists the accepted values.
// For slots with an alt-text setting, describe the image there in saved.values.
const images = {
  // Foreground image: 1448 × 1086 px (4:3). Alt text: media.foregroundAlt. Needs CORS from another domain
  "media.foregroundUrl": new URL("./images/foreground-image.png", import.meta.url).href,
  // Background image: 1448 × 1086 px (4:3). Alt text: media.backgroundAlt. Needs CORS from another domain
  "media.backgroundUrl": new URL("./images/background-image.png", import.meta.url).href,
};

const saved = {
  "mediaProvenance": [],
  "assetId": "flip-tiles",
  "assetVersion": "0.1.0-prototype.2",
  "configurationSchemaVersion": 1,
  "values": {
    "schemaVersion": 1,
    "entrance": true,
    "cornerRadius": 0,
    "frameWidth": null,
    "frameHeight": null,
    "mode": "pixel",
    "flipReach": 442,
    "flipDirection": "mixed",
    "depthStyle": "natural",
    "sizeMode": "fit",
    "backdropColor": "#090b0d",
    "touchMode": "interact",
    "strings": {
      "name": "Flip Tiles"
    },
    "revealSize": 340,
    "pixelSize": 64,
    "flipRadius": 1.3,
    "flipPropagation": 240,
    "flipSpeed": 800,
    "flipPerspective": 45,
    "tileDepth": 4,
    "flipVariation": 0.7,
    "responsiveSize": true,
    "dprCap": 2,
    "media": {
      "foreground": "misty-forest-gathering-bw",
      "background": "misty-forest-gathering-color",
      "foregroundUrl": "",
      "backgroundUrl": "",
      "foregroundAlt": "Foreground image",
      "backgroundAlt": "Background image",
      "fit": "cover",
      "foregroundFocalX": 0.5,
      "foregroundFocalY": 0.5,
      "backgroundFocalX": 0.5,
      "backgroundFocalY": 0.5,
      "grayscale": 0
    }
  }
};
if (saved.assetId !== contract.templateId || saved.configurationSchemaVersion !== contract.schemaVersion) throw new Error("Settings do not match this asset configuration contract.");
const values = contract.normalize(saved.values);
if (JSON.stringify(values) !== JSON.stringify(saved.values)) throw new Error("Settings are invalid for this package. Export them again.");
for (const [key, path] of Object.entries(images)) {
  const parts = key.split(".");
  parts.slice(0, -1).reduce((owner, part) => owner[part], values)[parts.at(-1)] = path;
}
const configured = contract.normalize(values);
// A path this package does not accept leaves the slot on its built-in placeholder.
if (typeof document !== "undefined") for (const key of Object.keys(images)) {
  if (!key.split(".").reduce((value, part) => value?.[part], configured)) console.warn(`${key}: this image path is not supported, so the slot shows its built-in placeholder. Use a path such as "/images/hero.jpg" or an http(s) URL.`);
}
export default contract.toRuntimeOptions(configured);
