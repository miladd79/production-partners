# Phase 06 — Hero video optimization

## Decision

Retain both active originals. No tested candidate met the exact first-frame and meaningful compression requirements together. The active MP4s and posters retain their original bytes.

## Source inspection

Both originals are silent, progressive H.264 High (avc1), 8-bit YUV 4:2:0 with limited-range BT.709, 30 fps, 1,506 frames and a 50.200 s duration. The original x264 encoder metadata reports CABAC, two reference frames, up to three B-frames, closed GOP and a 60-frame keyframe interval.

| Asset | Size (bytes) | Resolution | Level | Video bitrate | Original CRF |
| --- | ---: | --- | --- | ---: | ---: |
| Desktop V6.1 Web | 39,094,755 | 1920 × 1080 | 4.0 | 6.227 Mb/s | 20 |
| Mobile V6.1 Lite | 20,215,495 | 720 × 1280 | 3.1 | 3.219 Mb/s | 19 |

## Candidate encodes

FFmpeg 9.1 used libx264 preset slow at CRF 18 and 20. Both kept H.264 High, the original level, dimensions, decoded pixel format, range and color tags. Tests used three reference frames, up to three B-frames, VBV 10 Mb/s peak and 15 Mb buffer, passthrough timestamps at a 15,360 Hz MP4 track time base, and +faststart. The file-based browser delivery path favors AVC across the target devices. Alternative codecs were excluded because equivalent hardware decoding across the target devices was unverified. [Apple Safari video guidance](https://developer.apple.com/documentation/webkit/delivering-video-content-for-safari) · [Android media formats](https://developer.android.com/media/platform/supported-formats) · [Mozilla codec guide](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Video_codecs)

| Asset | Candidate | Bytes | Reduction | Mean VMAF | Min VMAF | Mean SSIM | Mean Y PSNR | Exact first frame | Identical frame timestamps |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| hero-desktop-v6.1-web.mp4 | crf18 | 40,054,763 | -2.46% | 98.2574 | 93.3115 | 0.9992 | 50.7661 | Fail | Yes |
| hero-mobile-v6.1-lite.mp4 | crf18 | 19,975,973 | 1.18% | 98.4390 | 92.8463 | 0.9988 | 48.8554 | Fail | Yes |
| hero-desktop-v6.1-web.mp4 | crf20 | 33,750,448 | 13.67% | 97.6386 | 92.3711 | 0.9989 | 49.7596 | Fail | Yes |
| hero-mobile-v6.1-lite.mp4 | crf20 | 16,097,437 | 20.37% | 97.7851 | 91.2513 | 0.9982 | 47.4716 | Fail | Yes |
| hero-desktop-v6.1-web.mp4 | remux | 39,094,756 | -0.00% | — | — | — | — | Pass | Yes |
| hero-mobile-v6.1-lite.mp4 | remux | 20,215,496 | -0.00% | — | — | — | — | Pass | Yes |

A stream-copy remux grew each file by one byte. Both CRF passes were scored against the delivered original across the full sequence. VMAF used the FFmpeg libvmaf default model. First-frame equality compares SHA-256 hashes of the decoded YUV planes. The paired stills include the opening, several locations across the whole edit and the two lowest-scoring frames for each encode. Native-resolution CRF 20 crops cover opening signage and wall texture, small wall-copy lettering, a blue lighting gradient and the mobile sign against vertical slats. Framing matches in the inspected frames and the visible differences in fine detail are subtle. Per-frame scores flag weaker passages during camera movement and in the floor/checkerboard sequence. The exact decoded first-frame check rules out both smaller CRF 20 encodes regardless of the pooled scores. Frame timestamps, duration, frame count and stream tags are recorded separately from visual comparisons.

## Playback and decoding

The browser fixture served the real PHP-rendered page from loopback, substituted a candidate only at the media response, and tested fullscreen playback, live Canvas splits and suspension at the gallery. Each sampling interval is approximately 0.9 s. Counts below show dropped frames / total frames during that window. The 390 px case uses the mobile file in a Windows desktop browser.

| Engine | Width | Variant | MP4 HTTP status | Fullscreen drop/total | Canvas drop/total | Canvas draws | Gallery |
| --- | ---: | --- | --- | --- | --- | ---: | --- |
| chromium | 1440 | original | 206 | 0/28 | 2/28 | 25 | Paused |
| chromium | 390 | original | 206 | 0/28 | 0/27 | 27 | Paused |
| chromium | 1440 | crf18 | 206 | 0/28 | 0/28 | 28 | Paused |
| chromium | 390 | crf18 | 206 | 1/28 | 0/27 | 27 | Paused |
| chromium | 1440 | crf20 | 206 | 0/28 | 0/28 | 28 | Paused |
| chromium | 390 | crf20 | 206 | 0/28 | 0/27 | 27 | Paused |
| firefox | 1440 | original | 206 | 3/29 | 0/28 | 19 | Paused |
| firefox | 390 | original | 206 | 0/27 | 0/28 | 19 | Paused |
| firefox | 1440 | crf18 | 206 | 0/28 | 0/27 | 17 | Paused |
| firefox | 390 | crf18 | 206 | 0/27 | 0/27 | 19 | Paused |
| firefox | 1440 | crf20 | 206 | 3/28 | 0/28 | 17 | Paused |
| firefox | 390 | crf20 | 206 | 0/27 | 0/27 | 20 | Paused |
| webkit | 1440 | original |  | — | — | 3 | Paused |
| webkit | 390 | original |  | — | — | 7 | Paused |
| webkit | 1440 | crf18 |  | — | — | 2 | Paused |
| webkit | 390 | crf18 |  | — | — | 11 | Paused |
| webkit | 1440 | crf20 |  | — | — | 3 | Paused |
| webkit | 390 | crf20 |  | — | — | 10 | Paused |

All tested files place the MP4 moov box before mdat. A 206 response demonstrates partial delivery in the loopback fixture. Production HTTP/CDN behavior was outside this run. The bundled Windows WebKit engine advanced the media clock, drew live canvases and paused at the gallery. Its frame counters stayed at zero, so dropped-frame rates are unavailable for that engine. Safari on physical Apple hardware and Android hardware decoding remain unverified. Short browser samples cannot establish decode cost or power equivalence.

FFmpeg software decoding with four decode threads, median of three full-file runs. These values include decode and null-output overhead.

| File | Wall seconds | User + system CPU seconds |
| --- | ---: | ---: |
| crf18-hero-desktop-v6.1-web.mp4 | 6.255 | 21.078 |
| crf18-hero-mobile-v6.1-lite.mp4 | 4.022 | 12.125 |
| crf20-hero-desktop-v6.1-web.mp4 | 6.924 | 21.640 |
| crf20-hero-mobile-v6.1-lite.mp4 | 3.242 | 9.875 |
| original-hero-desktop-v6.1-web.mp4 | 6.991 | 22.313 |
| original-hero-mobile-v6.1-lite.mp4 | 3.229 | 10.828 |

## Backups and evidence

Untouched originals are in `.hero-v61-backups/phase06-video-originals/`. Backups and active assets matched their source SHA-256 hashes.

- Desktop `29b90217d9e3ab1aa07b5493f3cbff7889e01d042140a2becadd33f6dc22c640`
- Mobile `47a0a7ea2f3b4f214f5ab9f821e45768c6ddab53080528d34d80d54f0a1307a8`

[Local candidate files, per-frame metrics and comparison sheets](<C:/Users/root/AppData/Local/Temp/pp-video-phase06>)
