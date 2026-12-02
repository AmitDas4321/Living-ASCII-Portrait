#!/usr/bin/env node
'use strict';

/**
 * Living ASCII Portrait — portrait-data.js Generator
 * Zero-dependency Node.js script that reads source.png and generates portrait-data.js
 * compatible with wallpaper.js.
 *
 * Usage:
 *   node generate-portrait.js
 *   node generate-portrait.js custom.png portrait-data.js
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { pathToFileURL, fileURLToPath } = require('url');

const INPUT_FILE = process.argv[2] || path.join(__dirname, 'source.png');
const OUTPUT_FILE = process.argv[3] || path.join(__dirname, 'portrait-data.js');

// Grid & coordinate system tuned for wallpaper.js
const SRC_W = 1024;
const TARGET_COLS = 340;
const CHAR_ASPECT = 0.60; // Monospace glyph width / height ratio

// Matches LID_SKIN_RAMP = [4, 6, 7, 8, 9, 12, 13, 14, 15] in wallpaper.js
const RAMP = " .,:;!-~=+o*#%@0W";

// Region constants matching wallpaper.js
const R_HAIR  = 1;
const R_FACE  = 2;
const R_EYE_L = 3;
const R_EYE_R = 4;
const R_BINDI = 5;
const R_HAND  = 6;
const R_BODY  = 7;

// ============================================================================
// Minimal zero-dependency PNG decoder (supports 8-bit color types 0, 2, 3, 4, 6)
// ============================================================================
function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePNG(buffer) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (!buffer.subarray(0, 8).equals(sig)) {
    throw new Error('Input file is not a valid PNG image.');
  }

  let width = 0, height = 0, bitDepth = 0, colorType = 0, interlace = 0;
  let plte = null;
  let trns = null;
  const idats = [];

  let pos = 8;
  while (pos < buffer.length) {
    const len = buffer.readUInt32BE(pos);
    const type = buffer.toString('ascii', pos + 4, pos + 8);
    const data = buffer.subarray(pos + 8, pos + 8 + len);

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
      if (bitDepth !== 8) {
        throw new Error(`Unsupported PNG bit depth: ${bitDepth} (expected 8-bit PNG).`);
      }
      if (interlace !== 0) {
        throw new Error('Interlaced PNGs are not supported. Please save as non-interlaced PNG.');
      }
    } else if (type === 'PLTE') {
      plte = data;
    } else if (type === 'tRNS') {
      trns = data;
    } else if (type === 'IDAT') {
      idats.push(data);
    } else if (type === 'IEND') {
      break;
    }
    pos += 12 + len;
  }

  const raw = zlib.inflateSync(Buffer.concat(idats));
  const channelsMap = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const bpp = channelsMap[colorType];
  if (!bpp) throw new Error(`Unsupported PNG color type: ${colorType}`);

  const stride = width * bpp;
  const recon = Buffer.alloc(height * stride);

  let inPos = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[inPos++];
    const rowStart = y * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[inPos++];
      const a = x >= bpp ? recon[rowStart + x - bpp] : 0;
      const b = y > 0 ? recon[rowStart - stride + x] : 0;
      const c = (x >= bpp && y > 0) ? recon[rowStart - stride + x - bpp] : 0;

      let out = val;
      if (filter === 1) out = (val + a) & 0xff;
      else if (filter === 2) out = (val + b) & 0xff;
      else if (filter === 3) out = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) out = (val + paethPredictor(a, b, c)) & 0xff;
      recon[rowStart + x] = out;
    }
  }

  // Convert to RGBA Uint8Array
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dst = (y * width + x) * 4;
      const src = y * stride + x * bpp;
      if (colorType === 6) {
        rgba[dst]     = recon[src];
        rgba[dst + 1] = recon[src + 1];
        rgba[dst + 2] = recon[src + 2];
        rgba[dst + 3] = recon[src + 3];
      } else if (colorType === 2) {
        rgba[dst]     = recon[src];
        rgba[dst + 1] = recon[src + 1];
        rgba[dst + 2] = recon[src + 2];
        rgba[dst + 3] = 255;
      } else if (colorType === 3) {
        const idx = recon[src];
        rgba[dst]     = plte ? plte[idx * 3] : idx;
        rgba[dst + 1] = plte ? plte[idx * 3 + 1] : idx;
        rgba[dst + 2] = plte ? plte[idx * 3 + 2] : idx;
        rgba[dst + 3] = (trns && idx < trns.length) ? trns[idx] : 255;
      } else if (colorType === 4) {
        const g = recon[src];
        rgba[dst] = rgba[dst + 1] = rgba[dst + 2] = g;
        rgba[dst + 3] = recon[src + 1];
      } else if (colorType === 0) {
        const g = recon[src];
        rgba[dst] = rgba[dst + 1] = rgba[dst + 2] = g;
        rgba[dst + 3] = 255;
      }
    }
  }

  return { width, height, rgba };
}

// ============================================================================
// Helpers
// ============================================================================
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function isSkinRGB(r, g, b) {
  // Skin-tone classifier using RGB + YCbCr bounds (works across light to deep skin tones
  // while rejecting highly saturated orange/red clothing)
  if (r < 60 || g < 35 || b < 20) return false;
  if (r <= g || r <= b) return false;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 15) return false;
  if (r - g < 6) return false;
  if (g < b * 0.85) return false;
  if (r / Math.max(1, g) > 1.72) return false;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  if (cb < 77 || cb > 127 || cr < 133 || cr > 173) return false;
  return true;
}

// ============================================================================
// AI Face & Eye Landmark Detector (MediaPipe BlazeFace + FaceMesh 468 + Iris)
// ============================================================================
async function detectFaceAndEyesML(imgW, imgH, rgba) {
  const humanPath = path.join(__dirname, 'node_modules', '@vladmandic', 'human', 'dist', 'human.node-wasm.js');
  const modelsPath = path.join(__dirname, 'node_modules', '@vladmandic', 'human', 'models');
  const wasmPath = path.join(__dirname, 'node_modules', '@tensorflow', 'tfjs-backend-wasm', 'dist');
  if (!fs.existsSync(humanPath) || !fs.existsSync(modelsPath) || !fs.existsSync(wasmPath)) {
    return null;
  }

  // Shim file:// fetch so Node.js loads bundled local .json/.bin/.wasm models offline
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const s = typeof url === 'string' ? url : url.href;
    if (s && s.startsWith('file://')) {
      const buf = fs.readFileSync(fileURLToPath(s));
      return new Response(buf, { status: 200 });
    }
    return origFetch(url, opts);
  };

  try {
    const Human = require(humanPath).default;
    const human = new Human({
      backend: 'wasm',
      wasmPath: pathToFileURL(wasmPath).href + '/',
      modelBasePath: pathToFileURL(modelsPath).href + '/',
      debug: false,
      face: {
        enabled: true,
        detector: { enabled: true, maxDetected: 1, minConfidence: 0.2, return: false },
        mesh: { enabled: true },
        iris: { enabled: true },
        description: { enabled: false },
        emotion: { enabled: false },
        antispoof: { enabled: false },
        liveness: { enabled: false },
      },
      body: { enabled: false },
      hand: { enabled: false },
      object: { enabled: false },
      gesture: { enabled: false },
      segmentation: { enabled: false },
    });

    await human.load();

    // Build RGB buffer (composite transparent pixels onto neutral dark gray for clean face detection)
    const rgb = new Uint8Array(imgW * imgH * 3);
    for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
      const a = rgba[i + 3] / 255;
      rgb[j]     = Math.round(rgba[i] * a + 18 * (1 - a));
      rgb[j + 1] = Math.round(rgba[i + 1] * a + 18 * (1 - a));
      rgb[j + 2] = Math.round(rgba[i + 2] * a + 18 * (1 - a));
    }

    const tensor = human.tf.tensor3d(rgb, [imgH, imgW, 3], 'int32');
    const res = await human.detect(tensor);
    human.tf.dispose(tensor);

    if (!res.face || res.face.length === 0) return null;
    const face = res.face[0];
    const [bx, by, bw, bh] = face.box;
    const ann = face.annotations || {};

    function eyeStats(upper, lower, iris) {
      const pts = [...(upper || []), ...(lower || [])];
      if (pts.length < 4) return null;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      let sx = 0, sy = 0;
      for (const p of pts) {
        if (p[0] < minX) minX = p[0];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] < minY) minY = p[1];
        if (p[1] > maxY) maxY = p[1];
        sx += p[0];
        sy += p[1];
      }
      // Prefer iris center if available, blended gently with eyelid contour center
      let cx = (minX + maxX) * 0.5;
      let cy = (minY + maxY) * 0.5;
      if (iris && iris.length > 0) {
        cx = cx * 0.45 + iris[0][0] * 0.55;
        cy = cy * 0.45 + iris[0][1] * 0.55;
      }
      const rx = Math.max(6.0, (maxX - minX) * 0.56);
      const ry = Math.max(4.6, (maxY - minY) * 0.72);
      return { x: cx, y: cy, rx, ry };
    }

    const eyeA = eyeStats(ann.leftEyeUpper0, ann.leftEyeLower0, ann.leftEyeIris);
    const eyeB = eyeStats(ann.rightEyeUpper0, ann.rightEyeLower0, ann.rightEyeIris);
    if (!eyeA || !eyeB) return null;

    // Sort by image X so leftEye is ALWAYS viewer's left and rightEye is ALWAYS viewer's right
    const [leftEye, rightEye] = eyeA.x <= eyeB.x ? [eyeA, eyeB] : [eyeB, eyeA];

    return {
      faceCxPx: bx + bw * 0.5,
      faceCyPx: by + bh * 0.5,
      faceRxPx: Math.max(14, bw * 0.5),
      faceRyPx: Math.max(18, bh * 0.5),
      leftEyePx: { x: leftEye.x, y: leftEye.y },
      rightEyePx: { x: rightEye.x, y: rightEye.y },
      leftEyeRx: leftEye.rx,
      leftEyeRy: leftEye.ry,
      rightEyeRx: rightEye.rx,
      rightEyeRy: rightEye.ry,
      confidence: face.boxScore || face.score || 1,
    };
  } catch (err) {
    console.warn(`ML face detection skipped (${err.message}); using heuristic fallback.`);
    return null;
  } finally {
    globalThis.fetch = origFetch;
  }
}

// ============================================================================
// Main Portrait Data Generation
// ============================================================================
async function generate() {
  if (!fs.existsSync(INPUT_FILE)) {
    console.error(`Error: Input image not found at ${INPUT_FILE}`);
    process.exit(1);
  }

  const pngBuf = fs.readFileSync(INPUT_FILE);
  const { width: imgW, height: imgH, rgba } = decodePNG(pngBuf);

  // Detect whether image has transparent background or opaque background
  let transparentCount = 0;
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] < 128) transparentCount++;
  }
  const hasAlphaCutout = transparentCount > (imgW * imgH * 0.05);

  // Sample corner color as fallback background if opaque
  const bgR = rgba[0], bgG = rgba[1], bgB = rgba[2];
  function isForeground(x, y) {
    const p = (y * imgW + x) * 4;
    if (hasAlphaCutout) return rgba[p + 3] >= 90;
    const dr = Math.abs(rgba[p] - bgR);
    const dg = Math.abs(rgba[p + 1] - bgG);
    const db = Math.abs(rgba[p + 2] - bgB);
    return (dr + dg + db) > 36;
  }

  // 1. Find foreground bounding box & head/face region
  let minX = imgW, maxX = 0, minY = imgH, maxY = 0;
  for (let y = 0; y < imgH; y++) {
    for (let x = 0; x < imgW; x++) {
      if (isForeground(x, y)) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const fgH = Math.max(1, maxY - minY);
  // Search upper 72% of foreground so both full-body photos AND close-up headshots are covered
  const headSearchMaxY = Math.min(imgH - 1, Math.round(minY + fgH * 0.72));

  // Locate skin rows in upper foreground and isolate the face oval (excluding neck/shoulders)
  const searchH = headSearchMaxY - minY + 1;
  const rowSkinCnt = new Int32Array(searchH);
  const rowSkinSumX = new Float64Array(searchH);
  for (let y = minY; y <= headSearchMaxY; y++) {
    let cnt = 0, sx = 0;
    for (let x = minX; x <= maxX; x++) {
      if (!isForeground(x, y)) continue;
      const p = (y * imgW + x) * 4;
      if (isSkinRGB(rgba[p], rgba[p + 1], rgba[p + 2])) {
        cnt++;
        sx += x;
      }
    }
    rowSkinCnt[y - minY] = cnt;
    rowSkinSumX[y - minY] = sx;
  }

  // Smooth horizontal skin width profile to ignore eye/brow/mouth dips
  const smoothCnt = new Float64Array(searchH);
  for (let i = 0; i < searchH; i++) {
    let s = 0, n = 0;
    for (let k = -2; k <= 2; k++) {
      const j = i + k;
      if (j >= 0 && j < searchH) { s += rowSkinCnt[j]; n++; }
    }
    smoothCnt[i] = s / n;
  }

  // Find the first substantial face peak (cheeks/forehead)
  let peakIdx = -1, peakVal = 0;
  for (let i = 0; i < searchH; i++) {
    if (smoothCnt[i] > peakVal) {
      peakVal = smoothCnt[i];
      peakIdx = i;
    }
    // Stop once we've clearly passed the face into a narrower neck region
    if (peakVal >= 12 && smoothCnt[i] < peakVal * 0.64 && i > peakIdx + Math.max(6, Math.round(peakVal * 0.18))) {
      break;
    }
  }

  let faceCxPx, faceCyPx, faceRxPx, faceRyPx;
  if (peakIdx >= 0 && peakVal >= 10) {
    // Walk up from peak to forehead top
    let faceTopI = peakIdx;
    while (faceTopI > 0 && smoothCnt[faceTopI - 1] >= peakVal * 0.28) faceTopI--;
    // Walk down from peak to chin/neck pinch
    let faceBotI = peakIdx;
    const maxFaceH = Math.round(peakVal * 1.38);
    while (
      faceBotI < searchH - 1 &&
      smoothCnt[faceBotI + 1] >= peakVal * 0.64 &&
      (faceBotI - faceTopI) < maxFaceH
    ) {
      faceBotI++;
    }

    const faceTopY = minY + faceTopI;
    const faceBotY = minY + faceBotI;
    const approxCx = rowSkinCnt[peakIdx] > 0 ? rowSkinSumX[peakIdx] / rowSkinCnt[peakIdx] : (minX + maxX) * 0.5;
    const halfBandX = Math.max(24, peakVal * 0.9);

    const xs = [];
    for (let y = faceTopY; y <= faceBotY; y++) {
      for (let x = Math.max(minX, Math.floor(approxCx - halfBandX)); x <= Math.min(maxX, Math.ceil(approxCx + halfBandX)); x++) {
        if (!isForeground(x, y)) continue;
        const p = (y * imgW + x) * 4;
        if (isSkinRGB(rgba[p], rgba[p + 1], rgba[p + 2])) {
          xs.push(x);
        }
      }
    }

    if (xs.length > 80) {
      xs.sort((a, b) => a - b);
      const p04 = xs[Math.floor(xs.length * 0.04)];
      const p96 = xs[Math.floor(xs.length * 0.96)];
      faceCxPx = (p04 + p96) * 0.5;
      faceCyPx = (faceTopY + faceBotY) * 0.5;
      faceRxPx = Math.max(14, (p96 - p04) * 0.52);
      faceRyPx = Math.max(18, (faceBotY - faceTopY) * 0.50);
    } else {
      faceCxPx = approxCx;
      faceCyPx = (faceTopY + faceBotY) * 0.5;
      faceRxPx = Math.max(14, peakVal * 0.52);
      faceRyPx = Math.max(18, (faceBotY - faceTopY) * 0.50);
    }
  } else {
    // Fallback heuristic if monochrome/grayscale image
    faceCxPx = (minX + maxX) * 0.5;
    faceCyPx = minY + fgH * 0.22;
    faceRxPx = fgH * 0.11;
    faceRyPx = fgH * 0.14;
  }

  // Helper: pixel luminance at (x, y)
  function lumAt(x, y) {
    const p = (y * imgW + x) * 4;
    return 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
  }

  // Score eye candidates using local eye-socket darkness + contrast against bright lower-eyelid/cheek skin
  // (naturally rejects eyebrows, which have dark eye sockets below them instead of bright cheek skin)
  function scoreEyeCandidates(x0, y0, x1, y1) {
    const rx = Math.max(2, Math.round(faceRxPx * 0.14));
    const ry = Math.max(1, Math.round(faceRyPx * 0.07));
    const rx0 = clamp(Math.round(x0), rx + 2, imgW - rx - 3);
    const rx1 = clamp(Math.round(x1), rx + 2, imgW - rx - 3);
    const ry0 = clamp(Math.round(y0), ry + 4, imgH - ry - 6);
    const ry1 = clamp(Math.round(y1), ry + 4, imgH - ry - 6);

    const candidates = [];
    for (let y = ry0; y <= ry1; y++) {
      for (let x = rx0; x <= rx1; x++) {
        // Must sit cleanly inside the interior of the face oval (never temple hair)
        const ex = (x - faceCxPx) / (faceRxPx * 0.84);
        const ey = (y - faceCyPx) / (faceRyPx * 0.84);
        if (ex * ex + ey * ey > 0.78) continue;

        let eyeSum = 0, eyeCnt = 0;
        for (let dy = -ry; dy <= ry; dy++) {
          for (let dx = -rx; dx <= rx; dx++) {
            if ((dx * dx) / (rx * rx + 0.5) + (dy * dy) / (ry * ry + 0.5) > 1.0) continue;
            const p = ((y + dy) * imgW + (x + dx)) * 4;
            if (rgba[p + 3] < 90) continue;
            eyeSum += 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
            eyeCnt++;
          }
        }
        if (eyeCnt < 4) continue;
        const eyeAvg = eyeSum / eyeCnt;

        // Average skin luminance directly below the eye (lower lid / upper cheek)
        let belowSum = 0, belowCnt = 0, belowSkinCnt = 0;
        const byStart = y + ry + 2;
        const byEnd = Math.min(imgH - 1, y + ry + Math.max(4, Math.round(faceRyPx * 0.16)));
        for (let by = byStart; by <= byEnd; by++) {
          for (let dx = -rx; dx <= rx; dx++) {
            const p = (by * imgW + (x + dx)) * 4;
            if (rgba[p + 3] < 90) continue;
            belowSum += 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
            if (isSkinRGB(rgba[p], rgba[p + 1], rgba[p + 2])) belowSkinCnt++;
            belowCnt++;
          }
        }
        if (belowCnt < 3) continue;
        // Require actual cheek skin below the eye (rejects hair / background edges)
        if (belowSkinCnt < belowCnt * 0.35) continue;
        const belowAvg = belowSum / belowCnt;

        const contrastBelow = belowAvg - eyeAvg;
        const score = contrastBelow * 0.95 + (255 - eyeAvg) * 0.50;
        candidates.push({ x, y, score, eyeAvg });
      }
    }
    candidates.sort((a, b) => b.score - a.score);
    return candidates.slice(0, 45);
  }

  // Refine an eye peak to the darkness-weighted centroid of its iris/pupil cluster
  function refineEyeCentroid(cx, cy) {
    const rx = Math.max(3, Math.round(faceRxPx * 0.18));
    const ry = Math.max(2, Math.round(faceRyPx * 0.10));
    let maxLum = 0;
    for (let dy = -ry; dy <= ry; dy++) {
      for (let dx = -rx; dx <= rx; dx++) {
        const px = clamp(Math.round(cx + dx), 0, imgW - 1);
        const py = clamp(Math.round(cy + dy), 0, imgH - 1);
        const l = lumAt(px, py);
        if (l > maxLum) maxLum = l;
      }
    }
    let wSum = 0, wx = 0, wy = 0;
    for (let dy = -ry; dy <= ry; dy++) {
      for (let dx = -rx; dx <= rx; dx++) {
        const px = clamp(Math.round(cx + dx), 0, imgW - 1);
        const py = clamp(Math.round(cy + dy), 0, imgH - 1);
        const p = (py * imgW + px) * 4;
        if (rgba[p + 3] < 90) continue;
        const l = lumAt(px, py);
        const dark = Math.max(0, maxLum - l);
        const w = dark * dark;
        wSum += w;
        wx += px * w;
        wy += py * w;
      }
    }
    return wSum > 0 ? { x: wx / wSum, y: wy / wSum } : { x: cx, y: cy };
  }

  const eyeYMin = faceCyPx - faceRyPx * 0.34;
  const eyeYMax = faceCyPx + faceRyPx * 0.08;
  const leftCands = scoreEyeCandidates(
    faceCxPx - faceRxPx * 0.72, eyeYMin,
    faceCxPx - faceRxPx * 0.20, eyeYMax
  );
  const rightCands = scoreEyeCandidates(
    faceCxPx + faceRxPx * 0.20, eyeYMin,
    faceCxPx + faceRxPx * 0.72, eyeYMax
  );

  let leftEyePx = { x: faceCxPx - faceRxPx * 0.45, y: faceCyPx - faceRyPx * 0.12 };
  let rightEyePx = { x: faceCxPx + faceRxPx * 0.45, y: faceCyPx - faceRyPx * 0.12 };

  if (leftCands.length > 0 && rightCands.length > 0) {
    let bestPairScore = -Infinity;
    let bestL = leftCands[0];
    let bestR = rightCands[0];
    const maxDy = Math.max(4, faceRyPx * 0.18);
    const minIod = faceRxPx * 0.72;
    const maxIod = faceRxPx * 1.42;

    for (const lc of leftCands) {
      for (const rc of rightCands) {
        const iod = rc.x - lc.x;
        if (iod < minIod || iod > maxIod) continue;
        const dy = Math.abs(lc.y - rc.y);
        if (dy > maxDy) continue;
        const midErr = Math.abs(((lc.x + rc.x) * 0.5) - faceCxPx);
        if (midErr > faceRxPx * 0.30) continue;

        const pairScore = lc.score + rc.score - dy * 4.5 - midErr * 0.5;
        if (pairScore > bestPairScore) {
          bestPairScore = pairScore;
          bestL = lc;
          bestR = rc;
        }
      }
    }
    leftEyePx = refineEyeCentroid(bestL.x, bestL.y);
    rightEyePx = refineEyeCentroid(bestR.x, bestR.y);
  }

  const iodPx = Math.max(12, Math.hypot(rightEyePx.x - leftEyePx.x, rightEyePx.y - leftEyePx.y));
  let leftEyeRx = Math.max(6.5, iodPx * 0.27);
  let leftEyeRy = Math.max(4.8, iodPx * 0.14);
  let rightEyeRx = leftEyeRx;
  let rightEyeRy = leftEyeRy;
  let detectorUsed = 'heuristic';

  // Prefer AI MediaPipe FaceMesh + Iris landmarks (works across any pose, crop, lighting, or skin tone)
  const ml = await detectFaceAndEyesML(imgW, imgH, rgba);
  if (ml) {
    faceCxPx = ml.faceCxPx;
    faceCyPx = ml.faceCyPx;
    faceRxPx = ml.faceRxPx;
    faceRyPx = ml.faceRyPx;
    leftEyePx = ml.leftEyePx;
    rightEyePx = ml.rightEyePx;
    leftEyeRx = ml.leftEyeRx;
    leftEyeRy = ml.leftEyeRy;
    rightEyeRx = ml.rightEyeRx;
    rightEyeRy = ml.rightEyeRy;
    detectorUsed = `AI MediaPipe FaceMesh + Iris (conf=${ml.confidence.toFixed(2)})`;
  }

  // 2. Compute grid dimensions & virtual portrait dimensions
  const srcW = SRC_W;
  const srcH = Math.round(SRC_W * (imgH / imgW));
  const cols = TARGET_COLS;
  const rows = Math.max(40, Math.round(cols * (imgH / imgW) * CHAR_ASPECT));

  // Pre-sample grid foreground & raw luminance for contrast normalization
  const gridFg = new Uint8Array(cols * rows);
  const gridRawLum = new Float32Array(cols * rows);
  const gridR = new Uint8Array(cols * rows);
  const gridG = new Uint8Array(cols * rows);
  const gridB = new Uint8Array(cols * rows);

  const fgLums = [];

  for (let row = 0; row < rows; row++) {
    const y0 = Math.floor((row / rows) * imgH);
    const y1 = Math.max(y0 + 1, Math.floor(((row + 1) / rows) * imgH));
    for (let col = 0; col < cols; col++) {
      const x0 = Math.floor((col / cols) * imgW);
      const x1 = Math.max(x0 + 1, Math.floor(((col + 1) / cols) * imgW));

      let sumR = 0, sumG = 0, sumB = 0, fgCnt = 0, totalCnt = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          totalCnt++;
          if (isForeground(x, y)) {
            const p = (y * imgW + x) * 4;
            sumR += rgba[p];
            sumG += rgba[p + 1];
            sumB += rgba[p + 2];
            fgCnt++;
          }
        }
      }

      const gIdx = row * cols + col;
      if (fgCnt >= totalCnt * 0.35 && fgCnt > 0) {
        const r = sumR / fgCnt;
        const g = sumG / fgCnt;
        const b = sumB / fgCnt;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        gridFg[gIdx] = 1;
        gridRawLum[gIdx] = lum;
        gridR[gIdx] = Math.round(r);
        gridG[gIdx] = Math.round(g);
        gridB[gIdx] = Math.round(b);
        fgLums.push(lum);
      }
    }
  }

  // Percentile-based tonal stretch so highlights are bright silver-white & dark hair stays visible
  fgLums.sort((a, b) => a - b);
  const pLow = fgLums[Math.floor(fgLums.length * 0.02)] ?? 0;
  const pHigh = fgLums[Math.floor(fgLums.length * 0.98)] ?? 255;
  const lumRange = Math.max(20, pHigh - pLow);

  // 3. Classify each cell into regions & build tuples
  const cells = [];
  const rampLen = RAMP.length;

  for (let row = 0; row < rows; row++) {
    const py = ((row + 0.5) / rows) * imgH;
    for (let col = 0; col < cols; col++) {
      const gIdx = row * cols + col;
      if (!gridFg[gIdx]) continue;

      const px = ((col + 0.5) / cols) * imgW;
      const r = gridR[gIdx];
      const g = gridG[gIdx];
      const b = gridB[gIdx];
      const rawLum = gridRawLum[gIdx];

      // Normalize luminance into [36, 255] with gentle contrast curve
      const norm = clamp((rawLum - pLow) / lumRange, 0, 1);
      const curved = Math.pow(norm, 0.88);
      const lum = clamp(Math.round(36 + curved * 219), 36, 255);
      const charIdx = clamp(Math.round(1 + curved * (rampLen - 2)), 1, rampLen - 1);

      // Region classification
      let reg = R_BODY;
      let hwInt = 0;
      let hs = 0;
      let hz = 0;
      let uOrEdge = 0;
      let vInt = 0;

      // Check left & right eyes first
      const ldu = (px - leftEyePx.x) / leftEyeRx;
      const ldv = (py - leftEyePx.y) / leftEyeRy;
      const rdu = (px - rightEyePx.x) / rightEyeRx;
      const rdv = (py - rightEyePx.y) / rightEyeRy;

      const fdx = (px - faceCxPx) / (faceRxPx * 1.15);
      const fdy = (py - faceCyPx) / (faceRyPx * 1.18);
      const faceDist = Math.hypot(fdx, fdy);

      if (ldu * ldu + ldv * ldv <= 1.0) {
        reg = R_EYE_L;
        uOrEdge = clamp(Math.round(ldu * 100), -100, 100);
        vInt = clamp(Math.round(ldv * 100), -100, 100);
      } else if (rdu * rdu + rdv * rdv <= 1.0) {
        reg = R_EYE_R;
        uOrEdge = clamp(Math.round(rdu * 100), -100, 100);
        vInt = clamp(Math.round(rdv * 100), -100, 100);
      } else if (
        py <= faceCyPx + faceRyPx * 1.25 &&
        Math.abs(px - faceCxPx) <= faceRxPx * 2.1 &&
        rawLum < 82 &&
        !isSkinRGB(r, g, b)
      ) {
        // Dark pixels around/above face -> Hair
        reg = R_HAIR;
        // Outer hair edge detection
        const isEdge = (
          col === 0 || col === cols - 1 || row === 0 || row === rows - 1 ||
          !gridFg[gIdx - 1] || !gridFg[gIdx + 1] || !gridFg[gIdx - cols] || !gridFg[gIdx + cols]
        );
        uOrEdge = isEdge ? 1 : 0;

        // Hair zone: 0=crown, 1=left, 2=right, 3=left shoulder, 4=right shoulder
        if (py < faceCyPx - faceRyPx * 0.55) {
          hz = 0;
          hwInt = isEdge ? 42 : 22;
        } else if (px < faceCxPx) {
          hz = py > faceCyPx + faceRyPx * 0.6 ? 3 : 1;
          hwInt = isEdge ? 68 : 40;
        } else {
          hz = py > faceCyPx + faceRyPx * 0.6 ? 4 : 2;
          hwInt = isEdge ? 68 : 40;
        }
        hs = ((col * 3 + Math.floor(row / 6)) % 12);
      } else if (faceDist <= 1.05 && isSkinRGB(r, g, b)) {
        reg = R_FACE;
      } else if (py > faceCyPx + faceRyPx * 1.3 && isSkinRGB(r, g, b)) {
        reg = R_HAND;
      } else {
        reg = R_BODY;
      }

      cells.push([col, row, charIdx, lum, reg, hwInt, hs, hz, uOrEdge, vInt]);
    }
  }

  const portraitData = {
    srcW,
    srcH,
    cols,
    rows,
    ramp: RAMP,
    faceCenter: [
      Number((faceCxPx / imgW).toFixed(4)),
      Number((faceCyPx / imgH).toFixed(4)),
    ],
    eyes: {
      left: {
        cx: Number((leftEyePx.x / imgW).toFixed(4)),
        cy: Number((leftEyePx.y / imgH).toFixed(4)),
      },
      right: {
        cx: Number((rightEyePx.x / imgW).toFixed(4)),
        cy: Number((rightEyePx.y / imgH).toFixed(4)),
      },
    },
    cells,
  };

  const output = `// Auto-generated from ${path.basename(INPUT_FILE)} by generate-portrait.js\nwindow.PORTRAIT_DATA = ${JSON.stringify(portraitData)};\n`;
  fs.writeFileSync(OUTPUT_FILE, output, 'utf8');

  // Print summary
  const regCounts = {};
  for (const c of cells) regCounts[c[4]] = (regCounts[c[4]] || 0) + 1;
  console.log(`Generated: ${OUTPUT_FILE}`);
  console.log(`Detector: ${detectorUsed}`);
  console.log(`Source PNG: ${imgW}x${imgH} (alphaCutout=${hasAlphaCutout})`);
  console.log(`Grid: ${cols}x${rows} -> ${cells.length} active ASCII cells`);
  console.log(`Face center: [${portraitData.faceCenter.join(', ')}]`);
  console.log(`Eyes: L(${portraitData.eyes.left.cx}, ${portraitData.eyes.left.cy}) R(${portraitData.eyes.right.cx}, ${portraitData.eyes.right.cy})`);
  console.log(`Regions: hair=${regCounts[1] || 0}, face=${regCounts[2] || 0}, eyeL=${regCounts[3] || 0}, eyeR=${regCounts[4] || 0}, hand=${regCounts[6] || 0}, body=${regCounts[7] || 0}`);
}

generate().catch((err) => {
  console.error(err);
  process.exit(1);
});
