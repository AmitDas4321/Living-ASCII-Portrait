# 🎨 Living ASCII Portrait

<p align="center">
  <img src="./public/banner.jpg" alt="Living ASCII Portrait Banner" width="100%">
</p>

<p align="center">
  <b>Open. Listen. Materialize. Breathe. ✨</b>
</p>

<h1 align="center">Living ASCII Portrait</h1>

<p align="center">
  <a href="#"><img src="https://img.shields.io/badge/Status-Active-success?style=for-the-badge"></a>
  <a href="#"><img src="https://img.shields.io/badge/Performance-60%20FPS-blue?style=for-the-badge"></a>
  <a href="#"><img src="https://img.shields.io/badge/Eye%20Detection-AI%20MediaPipe-purple?style=for-the-badge"></a>
</p>

<p align="center">
  <b>Interactive • Real-Time • Generative Art ⚡</b><br>
  Developed by <a href="https://amitdas.site">Amit Das</a>
</p>

---

## 🚀 Overview

**Living ASCII Portrait** is an interactive, real-time HTML5 Canvas experience that transforms any portrait image into a living monochrome ASCII artwork paired with synchronized HLS background music.

Visitors are greeted with a sleek monochrome **3D Envelope intro**—opening it starts the music seamlessly and triggers the ASCII portrait to materialize character-by-character from top to bottom, zoom smoothly toward the face, and come alive with realistic blinking, eye-tracking, flowing hair physics, subtle breathing motion, and interactive cursor/touch ripples.

It includes an offline AI-powered Node.js generator (`generate-portrait.js`) using **Google MediaPipe BlazeFace + 468-point FaceMesh + Iris** (`@vladmandic/human` on WASM) so you can drop in any `source.png`—full-body, half-body, or close-up—and get pixel-accurate eye detection automatically.

---

## ✨ Features

### ✉️ Interactive 3D Envelope & HLS Audio

- Monochrome 3D Animated Envelope Intro with Wax Seal & Rising Letter Note
- Synchronized HLS Audio Streaming (`audio/playlist.m3u8` via `hls.js` + Native Safari/iOS HLS)
- Instant Unmuted Playback on Envelope Open with Smooth Volume Fade-In & Seamless Looping
- Minimal Discreet Corner Mute/Unmute Toggle

### 🎬 Cinematic Timeline

- Top-to-Bottom ASCII Materialization (0–5s)
- Organic Lateral Ripple & Arrival Gleam
- Full Portrait Reveal Hold (5–7s)
- Smooth Cinematic Face Zoom (7–10.4s)
- Continuous Living Micro-Breathing Drift

### 👁️ AI-Detected Realistic Living Eyes

- Offline AI 468-Landmark MediaPipe FaceMesh + Iris Detection (Works Across Any Crop, Pose, Lighting, or Skin Tone)
- Automatic Heuristic Fallback if ML Packages Are Not Installed
- Natural Irregular Blinking with Curved Almond Eyelid Sweep & Double-Blinks
- Smooth Cursor-Tracked Eye Gaze & Calm Idle Micro-Saccades
- Delicate Silver-White Specular Catchlight Shimmer

### 🌬️ Flowing Hair & Living Motion

- Multi-Zone Continuous Breeze Waves (Crown, Sides & Shoulders)
- Drifting Stray Hair ASCII Particles
- Independent Subtle Breathing for Face, Hands & Body
- Gentle ASCII Highlight Flicker & Silver Bloom Glow

### 🖱️ Interactive Cursor & Touch Physics

- Smooth Spring-Damper Character Parting Around Cursor / Touch
- Directional Air-Current Wake on Hair Strands
- Expanding Concentric ASCII Ripples on Glide & Click
- Identity-Preserving Clamping on Eyes & Face

### 📱 Responsive Desktop & Mobile Framing

- Automatic Active Subject Bounding-Box Framing (Adapts to Any Source Image)
- Full-Width Centered, Bottom-Anchored Mobile View (`100dvh` Safe-Area Aware)
- Zero-GC Typed Array Engine for Crisp 60 FPS Retina Rendering
- Ready-to-Deploy `vercel.json` with Proper HLS MIME & Cache Headers

---

## 🧠 How It Works

1. Place any 8-bit PNG portrait saved as `source.png` in the project root (transparent cutout works best).
2. Run `npm install` once, then run `node generate-portrait.js` (or `npm run generate`) to decode the PNG, run AI MediaPipe FaceMesh + Iris detection for exact face & eye landmarks, and generate `portrait-data.js`.
3. Serve the folder locally (e.g., `npx serve .` or VS Code Live Server) and open it in your browser.
4. Tap/click the 3D envelope to start the background music and watch the ASCII portrait materialize and come alive.
5. Move or tap across the canvas to create ripples and watch the eyes blink and follow you.

---

## 📂 Project Structure

```text
Living-ASCII-Portrait/
├── index.html            # Main HTML entry point, 3D envelope intro, audio & canvas host
├── styles.css            # Monochrome 3D envelope, sound toggle & responsive 100dvh styling
├── wallpaper.js          # 60 FPS real-time ASCII simulation, renderer, envelope & HLS audio
├── portrait-data.js      # Pre-generated ASCII grid, face/eye coordinates & region data
├── generate-portrait.js  # AI MediaPipe FaceMesh + Iris PNG-to-ASCII generator script
├── audio/                # HLS audio stream (playlist.m3u8 + segment*.ts)
├── public/               # Static assets (banner.jpg)
├── package.json          # Generator dependencies (@vladmandic/human, tfjs, tfjs-backend-wasm)
├── vercel.json           # Vercel static hosting & HLS MIME/CORS header config
├── .gitignore            # Ignores source.png and node_modules/
└── source.png            # Your local source portrait image (8-bit PNG, gitignored)
```

---

## 🖼️ How to Use Your Own Image

Follow these steps to replace the portrait with your own photo:

### 1. Install Generator Dependencies (First Time Only)

```bash
npm install
```

### 2. Prepare Your Image

1. Choose the portrait photo you want to use (a transparent PNG cutout gives the cleanest look on the black canvas).
2. Save it as `source.png` in the project root folder.

### 3. Regenerate Portrait Data

```bash
node generate-portrait.js
```

*(or `npm run generate`)*

This runs offline AI MediaPipe FaceMesh + Iris detection on `source.png` and writes an updated `portrait-data.js` with exact eye positions, face center, and ASCII grid cells.

*(Optional: Pass custom filenames with `node generate-portrait.js custom.png portrait-data.js`.)*

### 4. Run the Project Locally

Because HLS audio (`audio/playlist.m3u8`) uses HTTP fetch, launch with a local static server rather than `file://`:

```bash
npx serve .
```

Or open `index.html` with **VS Code Live Server**.

---

## ⚡ Getting Started

### Clone Repository

```bash
git clone https://github.com/AmitDas4321/Living-ASCII-Portrait.git
cd Living-ASCII-Portrait
```

### Install & Generate (When Updating `source.png`)

```bash
npm install
npm run generate
```

### Launch Locally

```bash
npx serve .
```

---

## 🏗️ Tech Stack

### Frontend
- HTML5 Canvas (2D + Offscreen Bloom Pass)
- CSS3 (3D Transforms, `100dvh`, Glassmorphic Controls)
- Vanilla JavaScript (ES6+ & Typed Arrays)
- `hls.js` + Native Safari HLS Audio Streaming

### Generator & AI Tooling
- Node.js (Built-in `fs` & `zlib` PNG Decoder)
- `@vladmandic/human` (Offline MediaPipe BlazeFace + 468-Point FaceMesh + Iris)
- `@tensorflow/tfjs` & `@tensorflow/tfjs-backend-wasm`

---

## 🚀 Deployment

The site itself is 100% static (all AI processing runs locally during generation, and the browser only loads `portrait-data.js`). Deploy effortlessly on:

- **Vercel** (recommended — pre-configured via `vercel.json`)
- Netlify
- GitHub Pages

### Vercel Deployment

1. Push your project (including `portrait-data.js`, `audio/`, and `vercel.json`) to GitHub (`source.png` and `node_modules/` are automatically ignored via `.gitignore`).
2. Import the repository in Vercel.
3. `vercel.json` automatically configures `outputDirectory: "."`, skips unnecessary installs/builds, and sets proper `.m3u8` / `.ts` headers for HLS audio.
4. Click **Deploy**.

---

## ⚠️ Best Practices

- Keep all project files inside the same folder and do not rename `index.html`, `wallpaper.js`, `styles.css`, `portrait-data.js`, or `generate-portrait.js`.
- Always use an 8-bit non-interlaced PNG for `source.png` (transparent background recommended).
- Re-run `node generate-portrait.js` every time you replace `source.png`.
- Serve over HTTP/HTTPS (Live Server, `npx serve`, or Vercel) so HLS audio segments load cleanly.

---

## 📬 Support

<p align="center">
  <a href="https://t.me/BlueOrbitDevs">
    <img src="https://img.shields.io/badge/Telegram-Support-blue?style=for-the-badge&logo=telegram">
  </a>
</p>

---

## 📜 License

<img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge">

This project is available under the MIT License.

---

<p align="center">
  <b>Made with ❤️ by <a href="https://amitdas.site">Amit Das</a></b><br>
  🚀 Building modern digital experiences.
</p>

<p align="center">
  ⭐ If you like this project, consider giving it a star!
</p>
