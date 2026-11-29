function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

function number(value, fallback, minimum, maximum, step = null) {
  const parsed = Number(value);
  const finite = Number.isFinite(parsed) ? parsed : fallback;
  const clamped = Math.min(maximum, Math.max(minimum, finite));
  if (!step) return clamped;
  const decimals = (String(step).split(".")[1] || "").length;
  return Number((Math.round(clamped / step) * step).toFixed(decimals));
}

function integer(value, fallback, minimum, maximum) {
  return Math.round(number(value, fallback, minimum, maximum));
}

function choice(value, values, fallback) {
  return values.includes(value) ? value : fallback;
}

function source(value, fallback) {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : fallback;
}

export const flipTilesMediaLibrary = deepFreeze([
  { id: "misty-forest-gathering-bw", label: "Misty forest gathering — black and white", alt: "A girl gathering fruit beside a forest stream overlooking mountains, waterfalls and a distant castle in black and white.", src: new URL("../demo/media/misty-forest-gathering-bw.png", import.meta.url).href },
  { id: "misty-forest-gathering-color", label: "Misty forest gathering — color", alt: "A girl gathering fruit beside a forest stream overlooking mountains, waterfalls and a distant castle in color.", src: new URL("../demo/media/misty-forest-gathering-color.png", import.meta.url).href },
  {"id": "concrete-sanctuary", "label": "Concrete sanctuary", "alt": "Concrete sanctuary", src: new URL("../demo/media/concrete-sanctuary.jpg", import.meta.url).href },
  {"id": "coastal-studio", "label": "Coastal studio", "alt": "Coastal studio", src: new URL("../demo/media/coastal-studio.jpg", import.meta.url).href }
]);

function isLiveVideoMedia(value) {
  return Boolean(value && typeof value === "object" && value.nodeName === "VIDEO");
}

function mediaChoice(value, fallback) {
  // Phase 01.9: preserve a shared HTMLVideoElement for live VideoTexture faces.
  if (isLiveVideoMedia(value)) return value;
  const candidate = source(value, fallback);
  const direct = flipTilesMediaLibrary.find((item) => item.id === candidate || item.src === candidate);
  if (direct) return direct.id;
  // Keep saved bundled image selections portable across local, hosted, and downloaded demos.
  try {
    const path = new URL(candidate, "https://nt.example").pathname.split("/");
    if (path.includes("flip-tiles")) {
      const match = flipTilesMediaLibrary.find((item) => [new URL(item.src, "https://nt.example").pathname.split("/").at(-1), `${item.id}.png`, `${item.id}.jpg`].includes(path.at(-1)));
      if (match) return match.id;
    }
  } catch { /* Not a URL; only an image value the image field accepts can remain. */ }
  // A custom source must be a value the image field itself accepts; anything
  // else keeps the default selection.
  return portableImage(candidate) || fallback;
}

// The canonical image value, the same in every image contract: a JPEG, PNG or
// WebP data URL, a project path kept as written, or an http(s) URL without
// credentials. Anything else normalizes to "", which shows the slot's default image.
function portableImage(value) {
  if (typeof value !== "string" || value.length > 2_000_000) return "";
  if (/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return value;
  // Phase 01.3: allow same-tab blob: URLs for locally generated monochrome textures.
  if (/^blob:(https?|http|null):/i.test(value) || value.startsWith("blob:")) return value.length <= 4096 ? value : "";
  if (value.length > 2048 || /[\s<>\\\u0000-\u001f\u007f]/.test(value) || value.startsWith("//")) return "";
  if (/^(?:\.\.?\/|\/)/.test(value)) return value;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password && url.href.length <= 2048 ? url.href : "";
  } catch { return ""; }
}
const mediaItem = (id) => flipTilesMediaLibrary.find((item) => item.id === id);


export const flipTilesConfigurationDefaults = deepFreeze({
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
  "strings": { "name": "Flip Tiles" },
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
    "foregroundAlt": "",
    "backgroundAlt": "",
    "fit": "cover",
    "foregroundFocalX": 0.5,
    "foregroundFocalY": 0.5,
    "backgroundFocalX": 0.5,
    "backgroundFocalY": 0.5,
    "grayscale": 0
  }
});

export function normalizeFlipTilesConfiguration(input = {}) {
  input = input && typeof input === "object" ? input : {};
  const defaults = flipTilesConfigurationDefaults;
  const sizeMode = choice(input.sizeMode, ["fit", "custom"], input.frameWidth != null || input.frameHeight != null ? "custom" : "fit");
  const newCustomSize = sizeMode === "custom" && input.frameWidth == null && input.frameHeight == null;
  const depthStyle = input.depthStyle === null || (input.depthStyle === undefined && input.flipPerspective !== undefined) ? null : choice(input.depthStyle, ["subtle", "natural", "dramatic"], defaults.depthStyle);
  const result = {
    schemaVersion: 1,
    entrance: input.entrance === undefined ? defaults.entrance : input.entrance === true,
    flipReach: input.flipReach === null || (input.flipReach === undefined && ["revealSize", "flipRadius", "responsiveSize"].some(key => input[key] !== undefined)) ? null : number(input.flipReach, defaults.flipReach, 24, 1040, 1),
    flipDirection: choice(input.flipDirection, ["mixed", "side", "top"], defaults.flipDirection),
    depthStyle,
    sizeMode,
    backdropColor: input.backdropColor === "transparent" ? "transparent" : typeof input.backdropColor === "string" && /^#[0-9a-f]{6}$/i.test(input.backdropColor) ? input.backdropColor.toLowerCase() : defaults.backdropColor,
    touchMode: choice(input.touchMode, ["interact", "page"], defaults.touchMode),
    strings: { name: typeof input.strings?.name === "string" && input.strings.name.trim() ? input.strings.name.slice(0, 300) : defaults.strings.name },
    cornerRadius: number(input.cornerRadius, defaults.cornerRadius, 0, 80, 1),
    frameWidth: newCustomSize ? 800 : input.frameWidth == null ? null : number(input.frameWidth, 800, 160, 1600),
    frameHeight: newCustomSize ? 500 : input.frameHeight == null ? null : number(input.frameHeight, 500, 160, 1000),
    mode: defaults.mode,
    revealSize: integer(input.revealSize, defaults.revealSize, 48, 520),
    pixelSize: integer(input.pixelSize, defaults.pixelSize, 6, 120),
    flipRadius: number(input.flipRadius, defaults.flipRadius, 0.5, 2, 0.05),
    flipPropagation: number(input.flipPropagation, defaults.flipPropagation, 80, 1000, 10),
    flipSpeed: number(input.flipSpeed, defaults.flipSpeed, 180, 1600, 10),
    flipPerspective: depthStyle === null ? number(input.flipPerspective, defaults.flipPerspective, 20, 75) : { subtle: 20, natural: 45, dramatic: 70 }[depthStyle],
    tileDepth: number(input.tileDepth, defaults.tileDepth, 0, 12, 0.5),
    flipVariation: number(input.flipVariation, defaults.flipVariation, 0, 1, 0.05),
    responsiveSize: input.responsiveSize === undefined ? defaults.responsiveSize : Boolean(input.responsiveSize),
    dprCap: number(input.dprCap, defaults.dprCap, 1, 2, 0.25),
    media: {
      foreground: mediaChoice(input.media?.foreground, defaults.media.foreground),
      background: mediaChoice(input.media?.background, defaults.media.background),
      foregroundUrl: portableImage(input.media?.foregroundUrl),
      backgroundUrl: portableImage(input.media?.backgroundUrl),
      foregroundAlt: String(input.media?.foregroundAlt || "").slice(0, 240),
      backgroundAlt: String(input.media?.backgroundAlt || "").slice(0, 240),
      fit: choice(input.media?.fit, ["cover", "contain"], defaults.media.fit),
      foregroundFocalX: number(input.media?.foregroundFocalX, defaults.media.foregroundFocalX, 0, 1, 0.01),
      foregroundFocalY: number(input.media?.foregroundFocalY, defaults.media.foregroundFocalY, 0, 1, 0.01),
      backgroundFocalX: number(input.media?.backgroundFocalX, defaults.media.backgroundFocalX, 0, 1, 0.01),
      backgroundFocalY: number(input.media?.backgroundFocalY, defaults.media.backgroundFocalY, 0, 1, 0.01),
      grayscale: number(input.media?.grayscale, defaults.media.grayscale, 0, 1, 0.01),
    },
  };
  return Object.fromEntries(Object.keys(defaults).map(key => [key, result[key]]));
}


export function flipTilesRuntimeOptions(configuration) {
  const normalized = normalizeFlipTilesConfiguration(configuration);
  const media = normalized.media;
  const { foregroundUrl, backgroundUrl, ...runtimeMedia } = media;
  const resolveLayer = (layer, url) => {
    if (isLiveVideoMedia(media[layer])) return media[layer];
    return url || mediaItem(media[layer])?.src || media[layer];
  };
  return {
    ...normalized,
    media: {
      ...runtimeMedia,
      foreground: resolveLayer("foreground", foregroundUrl),
      background: resolveLayer("background", backgroundUrl),
      foregroundAlt: media.foregroundAlt || (media.foregroundUrl ? "Uploaded foreground photograph" : mediaItem(media.foreground)?.alt) || "Foreground photograph",
      backgroundAlt: media.backgroundAlt || (media.backgroundUrl ? "Uploaded background photograph" : mediaItem(media.background)?.alt) || "Background photograph",
      grayscale: media.grayscale,
    },
  };
}

const range = (key, label, minimum, maximum, step, unit, hint, visibleWhen = null) => ({
  key,
  label,
  type: "range",
  min: minimum,
  max: maximum,
  step,
  unit,
  hint,
  ...(visibleWhen ? { visibleWhen } : {}),
});

const mediaOptions = flipTilesMediaLibrary.map(({ id, label, src }) => ({ label, value: id, src }));

const editorGroups = [
  { id: "effect", title: "Tiles", level: "simple", fields: [
    { ...range("flipReach", "Flip reach", 24, 1040, 1, "px", "Width of the area that flips around the pointer. Scales with the image size."), fallback: 442, nullLabel: "Legacy reach" },
    range("pixelSize", "Tile size", 12, 120, 1, "px", "Requested tile size. Dense grids may use larger tiles to stay within the rendering budget; fitting whole rows and columns can make tiles slightly smaller."),
    range("flipSpeed", "Flip duration", 180, 1600, 10, "ms", "Time for each tile to settle on the reverse image."),
    { key: "flipDirection", label: "Flip direction", type: "segmented", options: [{ value: "mixed", label: "Mixed" }, { value: "side", label: "Side to side" }, { value: "top", label: "Top over bottom" }], hint: "Turning tiles finish their current direction before adopting a new one." },
  ] },
  { id: "surface", title: "Surface", level: "simple", fields: [
    { key: "sizeMode", label: "Size", type: "segmented", options: [{ value: "fit", label: "Fit container" }, { value: "custom", label: "Custom" }] },
    { ...range("frameWidth", "Image width", 160, 1600, 1, "px", "Independent width, bounded by the host."), fallback: 800, nullLabel: "Fit container", numberInput: true, resets: { sizeMode: "custom" } },
    { ...range("frameHeight", "Image height", 160, 1000, 1, "px", "Authored height on an auto-height page; bounded by a dimensioned host."), fallback: 500, nullLabel: "Fit container", numberInput: true, resets: { sizeMode: "custom" } },
    range("cornerRadius", "Corners", 0, 80, 1, "px", "Outer surface only. Default 0 px is square. Choose 0–80 px; CSS bounds rounding to half the shorter rendered side."),
    { key: "media.fit", label: "Image fit", type: "segmented", options: [{ label: "Cover", value: "cover" }, { label: "Contain", value: "contain" }] },
  ] },
  { id: "images", title: "Images", level: "simple", fields: [
    ...["foreground", "background"].flatMap(layer => [
      { key: `media.${layer}`, label: layer === "foreground" ? "Foreground image" : "Background image", type: "image", crossOrigin: "anonymous", options: mediaOptions, imageUrlKey: `media.${layer}Url`, altKey: `media.${layer}Alt`, focalXKey: `media.${layer}FocalX`, focalYKey: `media.${layer}FocalY` },
      { key: `media.${layer}Alt`, label: "Image description", type: "text", maxLength: 240 },
      { ...range(`media.${layer}FocalX`, "Crop X", 0, 1, .01, "ratio", "Horizontal crop for Cover. Contain shows the full image."), display: { kind: "linear", factor: 100, unit: "%", step: 1, precision: 0 }, visibleWhen: { key: "media.fit", equals: "cover" } },
      { ...range(`media.${layer}FocalY`, "Crop Y", 0, 1, .01, "ratio", "Vertical crop for Cover. Contain shows the full image."), display: { kind: "linear", factor: 100, unit: "%", step: 1, precision: 0 }, visibleWhen: { key: "media.fit", equals: "cover" } },
    ]),
  ] },
  { id: "detail", title: "Motion & touch", level: "simple", fields: [
    range("flipPropagation", "Wave speed", 80, 1000, 10, "px/s", "Speed of the wave through neighboring tiles."),
    { key: "depthStyle", label: "3D depth", type: "segmented", options: [{ value: "subtle", label: "Subtle" }, { value: "natural", label: "Natural" }, { value: "dramatic", label: "Dramatic" }], hint: "Subtle keeps turns flatter; Natural adds perspective; Dramatic makes turns more pronounced. The image stays aligned at rest. Older custom depths stay unchanged until you choose one." },
    range("tileDepth", "Tile thickness", 0, 12, .5, "px", "Depth visible on rotating tile sides."),
    { key: "entrance", label: "Arrival", type: "toggle", hint: "Assemble the image with a diagonal tile fold on mount. Interaction settles it immediately; reduced motion skips it." },
    { key: "touchMode", label: "On touch screens", type: "segmented", options: [{ value: "interact", label: "Interact" }, { value: "page", label: "Scroll the page" }] },
    { key: "strings.name", label: "Name for screen readers", type: "text", maxLength: 300, hint: "Used when the host has no aria-label or aria-labelledby." },
  ] },
];

export const flipTilesConfigurationContract = deepFreeze({
  schemaVersion: 1, templateId: "flip-tiles", title: "Flip Tiles",
  defaults: flipTilesConfigurationDefaults, normalize: normalizeFlipTilesConfiguration, toRuntimeOptions: flipTilesRuntimeOptions,
  actions: [{ id: "startEntrance", label: "Replay arrival" }, { id: "centerReveal", label: "Flip the center" }, { id: "reset", label: "Restore image" }],
  presetPreservedFields: ["entrance", "sizeMode", "frameWidth", "frameHeight", "cornerRadius", "backdropColor", "touchMode", "strings.name", ...Object.keys(flipTilesConfigurationDefaults.media).map(key => `media.${key}`)],
  presets: [
    { id: "default", label: "Turning tiles", values: { pixelSize: 64, flipSpeed: 800, tileDepth: 4, flipVariation: .7 } },
    { id: "crisp", label: "Crisp grid", values: { pixelSize: 40, flipSpeed: 450, tileDepth: 2, flipVariation: .2 } },
    { id: "sculptural", label: "Sculptural", values: { pixelSize: 96, flipSpeed: 1100, tileDepth: 8, flipVariation: .9 } },
  ],
  editorGroups: (editorGroups.map(group => ({ ...group, fields: group.fields.filter(field => field.key !== "sizeMode") }))).map(group => ({ ...group, fields: group.fields.map(field =>
    ["pixelSize","frameWidth","frameHeight","cornerRadius","tileDepth"].includes(field.key) ? { ...field, editorCategory: 'layout' }
      : ["media.fit"].includes(field.key) ? { ...field, editorCategory: 'images' } : field) })),
  groups: [...editorGroups.map(group => ({ ...group, fields: group.fields.map(field => field.key === "pixelSize" ? { ...field, min: 6 } : field) })), { id: "developer", title: "Developer controls", level: "advanced", fields: [
    range("flipVariation", "Randomness", 0, 1, .05, "", "Small differences in timing, duration and intermediate rotation."),
    { key: "backdropColor", label: "Backdrop", type: "color", allowTransparent: true, hint: "Behind turning tiles in Cover and Contain, transparent images, and letterboxing." },
    range("revealSize", "Legacy interaction size", 48, 520, 4, "px", "Legacy diameter before responsive scaling. Used when flipReach is null."),
    range("flipRadius", "Legacy propagation radius", .5, 2, .05, "×", "Legacy outer reach multiplier; wave timing also retains the unmultiplied radius."),
    { key: "responsiveSize", label: "Responsive scaling", type: "toggle" },
    range("flipPerspective", "Legacy perspective", 20, 75, .01, "°", "Arbitrary perspective, used when depthStyle is null."),
    range("dprCap", "Pixel ratio cap", 1, 2, .25, "×", "Bound the canvas resolution."),
  ] }],
});

export { flipTilesConfigurationDefaults as defaults, flipTilesConfigurationContract as configurationContract };
