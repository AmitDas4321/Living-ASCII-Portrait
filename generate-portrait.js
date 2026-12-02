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

const INPUT_FILE = process.argv[2] || path.join(__dirname, 'source.png');
const OUTPUT_FILE = process.argv[3] || path.join(__dirname, 'portrait-data.js');

// Grid & coordinate system tuned for wallpaper.js
const SRC_W = 1024;
const TARGET_COLS = 240;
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
  // Broad skin-tone classifier (works across light to deep skin tones)
  if (r < 60 || g < 35 || b < 20) return false;
  if (r <= g || r <= b) return false;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 15) return false;
  if (r - g < 8) return false;
  if (g < b * 0.85) return false;
  return true;
}

// ============================================================================
// Main Portrait Data Generation
// ============================================================================
function generate() {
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
  const headSearchMaxY = Math.min(imgH - 1, Math.round(minY + fgH * 0.34));

  // Locate skin pixels in upper 34% of foreground (head only) to find face center & size
  let skinSumX = 0, skinSumY = 0, skinCnt = 0;
  let skinMinX = imgW, skinMaxX = 0, skinMinY = imgH, skinMaxY = 0;
  for (let y = minY; y <= headSearchMaxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (!isForeground(x, y)) continue;
      const p = (y * imgW + x) * 4;
      if (isSkinRGB(rgba[p], rgba[p + 1], rgba[p + 2])) {
        skinSumX += x;
        skinSumY += y;
        skinCnt++;
        if (x < skinMinX) skinMinX = x;
        if (x > skinMaxX) skinMaxX = x;
        if (y < skinMinY) skinMinY = y;
        if (y > skinMaxY) skinMaxY = y;
      }
    }
  }

  let faceCxPx, faceCyPx, faceRxPx, faceRyPx;
  if (skinCnt > 100) {
    faceCxPx = skinSumX / skinCnt;
    faceCyPx = skinSumY / skinCnt;
    faceRxPx = Math.max(20, (skinMaxX - skinMinX) * 0.48);
    faceRyPx = Math.max(24, (skinMaxY - skinMinY) * 0.48);
  } else {
    // Fallback heuristic if monochrome/grayscale image
    faceCxPx = (minX + maxX) * 0.5;
    faceCyPx = minY + fgH * 0.22;
    faceRxPx = fgH * 0.11;
    faceRyPx = fgH * 0.14;
  }

  // Refine eye centers by finding darkest localized clusters strictly inside the face interior
  function findDarkestInBox(x0, y0, x1, y1) {
    let bestX = (x0 + x1) * 0.5;
    let bestY = (y0 + y1) * 0.5;
    let bestScore = Infinity;
    const rx0 = clamp(Math.round(x0), 4, imgW - 5);
    const rx1 = clamp(Math.round(x1), 4, imgW - 5);
    const ry0 = clamp(Math.round(y0), 4, imgH - 5);
    const ry1 = clamp(Math.round(y1), 4, imgH - 5);

    for (let y = ry0; y <= ry1; y++) {
      for (let x = rx0; x <= rx1; x++) {
        // Ensure point is well inside the face oval (not hair on the temple/forehead edge)
        const ex = (x - faceCxPx) / (faceRxPx * 0.85);
        const ey = (y - faceCyPx) / (faceRyPx * 0.85);
        if (ex * ex + ey * ey > 0.88) continue;

        // 5x5 average luminance
        let sum = 0, cnt = 0;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const p = ((y + dy) * imgW + (x + dx)) * 4;
            if (rgba[p + 3] < 90) continue;
            sum += 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
            cnt++;
          }
        }
        if (cnt > 18) {
          const avg = sum / cnt;
          if (avg < bestScore) {
            bestScore = avg;
            bestX = x;
            bestY = y;
          }
        }
      }
    }
    return { x: bestX, y: bestY };
  }

  const eyeYMin = faceCyPx - faceRyPx * 0.34;
  const eyeYMax = faceCyPx + faceRyPx * 0.10;
  const leftEyePx = findDarkestInBox(
    faceCxPx - faceRxPx * 0.56, eyeYMin,
    faceCxPx - faceRxPx * 0.14, eyeYMax
  );
  const rightEyePx = findDarkestInBox(
    faceCxPx + faceRxPx * 0.14, eyeYMin,
    faceCxPx + faceRxPx * 0.56, eyeYMax
  );

  const eyeRxPx = Math.max(5, faceRxPx * 0.21);
  const eyeRyPx = Math.max(3.5, faceRyPx * 0.11);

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
      const ldu = (px - leftEyePx.x) / eyeRxPx;
      const ldv = (py - leftEyePx.y) / eyeRyPx;
      const rdu = (px - rightEyePx.x) / eyeRxPx;
      const rdv = (py - rightEyePx.y) / eyeRyPx;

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
  console.log(`Source PNG: ${imgW}x${imgH} (alphaCutout=${hasAlphaCutout})`);
  console.log(`Grid: ${cols}x${rows} -> ${cells.length} active ASCII cells`);
  console.log(`Face center: [${portraitData.faceCenter.join(', ')}]`);
  console.log(`Eyes: L(${portraitData.eyes.left.cx}, ${portraitData.eyes.left.cy}) R(${portraitData.eyes.right.cx}, ${portraitData.eyes.right.cy})`);
  console.log(`Regions: hair=${regCounts[1] || 0}, face=${regCounts[2] || 0}, eyeL=${regCounts[3] || 0}, eyeR=${regCounts[4] || 0}, hand=${regCounts[6] || 0}, body=${regCounts[7] || 0}`);
}

generate();
