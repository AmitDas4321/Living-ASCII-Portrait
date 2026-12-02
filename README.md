# 🎨 Living ASCII Portrait

<p align="center">
  <img src="./public/banner.jpg" alt="Living ASCII Portrait Banner" width="100%">
</p>

<p align="center">
  <b>Materialize. Breathe. Interact. ✨</b>
</p>

<h1 align="center">Living ASCII Portrait</h1>

<p align="center">
  <a href="#"><img src="https://img.shields.io/badge/Status-Active-success?style=for-the-badge"></a>
  <a href="#"><img src="https://img.shields.io/badge/Performance-60%20FPS-blue?style=for-the-badge"></a>
  <a href="#"><img src="https://img.shields.io/badge/Dependencies-Zero-orange?style=for-the-badge"></a>
</p>

<p align="center">
  <b>Interactive • Real-Time • Generative Art ⚡</b><br>
  Developed by <a href="https://amitdas.site">Amit Das</a>
</p>

---

## 🚀 Overview

**Living ASCII Portrait** is an interactive, real-time HTML5 Canvas experience that transforms any portrait image into a living monochrome ASCII artwork.

Built with zero external libraries, the portrait materializes character-by-character from top to bottom, performs a smooth cinematic zoom toward the face, and comes alive with realistic blinking, eye-tracking, flowing hair physics, subtle breathing motion, and interactive cursor ripples.

It also includes a built-in zero-dependency Node.js generator (`generate-portrait.js`) so you can swap in your own `source.png` and regenerate `portrait-data.js` in seconds.

---

## ✨ Features

### 🎬 Cinematic Timeline

- Top-to-Bottom ASCII Materialization (0–5s)
- Organic Lateral Ripple & Arrival Gleam
- Full Portrait Reveal Hold (5–7s)
- Smooth Cinematic Face Zoom (7–10.4s)
- Continuous Living Micro-Breathing Drift

### 👁️ Realistic Living Eyes

- Natural Irregular Blinking & Occasional Double-Blinks
- Smooth Cursor-Tracked Eye Gaze
- Calm Idle Micro-Saccades When Cursor Is Inactive
- Delicate Silver-White Specular Catchlight Shimmer

### 🌬️ Flowing Hair & Living Motion

- Multi-Zone Continuous Breeze Waves (Crown, Sides & Shoulders)
- Drifting Stray Hair ASCII Particles
- Independent Subtle Breathing for Face, Hands & Body
- Gentle ASCII Highlight Flicker & Silver Bloom Glow

### 🖱️ Interactive Cursor Physics

- Smooth Spring-Damper Character Parting Around Cursor
- Directional Air-Current Wake on Hair Strands
- Expanding Concentric ASCII Ripples on Glide & Click
- Identity-Preserving Clamping on Eyes & Face

### ⚡ Performance & Tooling

- Zero-GC Typed Array Engine for Crisp 60 FPS Rendering
- Retina / High-DPI Canvas Scaling & Frustum Culling
- Zero-Dependency Node.js PNG-to-ASCII Generator (`generate-portrait.js`)
- Responsive Full-Screen Framing Across Desktop & Mobile

---

## 🧠 How It Works

1. Provide any 8-bit PNG portrait saved as `source.png` (transparent cutout works best).
2. Run `node generate-portrait.js` to decode the PNG, detect face/eye/hair/body regions, and generate `portrait-data.js`.
3. Open `index.html` in your browser or with VS Code Live Server.
4. Watch the ASCII characters rain down and lock into your portrait.
5. Move or click your cursor across the canvas to interact with the ASCII field and watch the eyes follow you.

---

## 📂 Project Structure

```text
Living-ASCII-Portrait/
├── index.html            # Main HTML entry point & canvas host
├── styles.css            # Full-screen pure black canvas styling
├── wallpaper.js          # 60 FPS real-time ASCII simulation & renderer
├── portrait-data.js      # Pre-generated ASCII grid & region data
├── generate-portrait.js  # Zero-dependency Node.js generator script
└── source.png            # Your source portrait image (8-bit PNG)
```

---

## 🖼️ How to Use Your Own Image

Follow these simple steps to replace the portrait with your own photo:

### 1. Prepare Your Image

1. Choose the portrait photo you want to use (a transparent PNG cutout gives the cleanest look on the black canvas).
2. Rename it to `source.png` and replace the existing `source.png` in this folder.

### 2. Regenerate Portrait Data

Open a terminal in the project folder and run:

```bash
node generate-portrait.js
```

This automatically reads `source.png` and generates a fresh `portrait-data.js` with updated grid cells, luminance mapping, and face/eye/hair regions.

*(Optional: Pass custom filenames with `node generate-portrait.js custom.png portrait-data.js`.)*

### 3. Run the Project

1. Open the folder in **Visual Studio Code**.
2. Install the **Live Server** extension (if not already installed).
3. Right-click `index.html` → select **Open with Live Server**.
4. Enjoy your Living ASCII Portrait in the browser!

---

## ⚡ Getting Started

Follow these steps to run the project locally.

### Clone Repository

```bash
git clone https://github.com/AmitDas4321/Living-ASCII-Portrait.git

cd Living-ASCII-Portrait
```

### Generate Portrait Data (Optional — Required When Changing `source.png`)

```bash
node generate-portrait.js
```

### Launch Locally

Open `index.html` with **VS Code Live Server** or any local static server:

```bash
npx serve .
```

---

## 🏗️ Tech Stack

The technologies used in this project include:

### Frontend
- HTML5 Canvas (2D + Offscreen Bloom Pass)
- CSS3
- Vanilla JavaScript (ES6+ & Typed Arrays)

### Tooling & Generator
- Node.js (Built-in `fs` & `zlib` — Zero External Dependencies)
- Visual Studio Code & Live Server
- Git & GitHub

---

## 🎯 Project Objectives

- Create a cinematic, 60 FPS generative ASCII portrait purely on HTML5 Canvas.
- Combine region-aware animation layers (eyes, hair, breathing, cursor physics).
- Keep the entire runtime and image-to-ASCII pipeline 100% dependency-free.
- Deliver a smooth, responsive, interactive visual experience on any screen size.

---

## 🚀 Deployment

The project is completely static and can be deployed effortlessly on:

- Vercel
- Netlify
- GitHub Pages

### Vercel Deployment

1. Push your project (including the generated `portrait-data.js`) to GitHub.
2. Open Vercel and import the repository.
3. No build command is required — deploy directly as a static site.
4. Click **Deploy**.

---

## ⚠️ Best Practices

- Keep all project files inside the same folder.
- Do not rename `index.html`, `wallpaper.js`, `styles.css`, `portrait-data.js`, or `generate-portrait.js`.
- Always use an 8-bit non-interlaced PNG for `source.png` (transparent background recommended).
- Re-run `node generate-portrait.js` every time you replace `source.png`.
- Test across desktop and mobile viewports for smooth framing.

---

## ❤️ Why This Project?

ASCII art blends retro terminal aesthetics with modern interactive graphics.

**Living ASCII Portrait** explores how lightweight math, spring-damper physics, typed arrays, and Canvas 2D rendering can turn a static portrait into an expressive, living digital artwork—without needing heavy frameworks or external libraries.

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
