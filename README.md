# RoadGuard AI — Netlify / Browser Edition

A static, single-page companion to the original Python RoadGuard AI hackathon prototype. Camera, image and video input are analyzed on the user's own device. There is no backend, database, paid API, WebRTC server or account login.

## Quick start (Windows / macOS / Linux)

1. Extract the ZIP. Copy its files into the **root of your existing Road-Guard-AI repository** (the directory containing `two whiller safety`). Keep the original Python folder unchanged.
2. Open PowerShell or Terminal in the repository root.
3. Run:

   ```powershell
   python -m http.server 8000 --directory web
   ```

   If Windows uses the Python Launcher, try `py -m http.server 8000 --directory web`.

4. Visit http://localhost:8000/ in Chrome or Edge. Use **Run demo** to see the simulated overlap, or upload a real road image / video. Use **Start camera** and allow camera access for live inference.
5. Select Stop before closing the local server. Press Ctrl+C in the terminal to stop it.

Do not open the HTML using a file:// URL: model asset fetches require HTTP, and camera access needs localhost or HTTPS. The web app needs no Python libraries.

## Deploy in less than a minute (manual)

1. Open https://app.netlify.com/drop and sign in.
2. Drag the **web** folder (not the whole repository, not the ZIP's parent folder) onto Netlify Drop.
3. Open the HTTPS site URL and test real image upload, the demo and camera permission.

Alternatively connect the existing GitHub repository in Netlify:
- Branch: `main`
- Base directory: blank
- Build command: blank
- Publish directory: `web`
- Environment variables: none.

`netlify.toml` configures the publish directory. The models and runtime are already in `web/vendor/`, so nothing needs to download at build time. Only the `web/` folder is public — never publish the repository root or the original Python directory.

## What is implemented

- Camera, image and local video sources, live class boxes and confidence values.
- Person, car, motorcycle, bus, and truck detection.
- Lightweight IoU-based object association / tracking IDs.
- Pedestrian/vehicle bounding-box overlap warnings; one alert per continuous episode.
- Optional audible warning, confidence threshold, counts and frame-rate indicator.
- Browser-local event history (maximum 200), CSV download, reset history.
- Explicitly labeled synthetic road demo that needs no camera and never pretends to be real detection.
- Responsive single-page interface and accessible controls.
- Original Python team attribution and experimental limitations.

## Model choice

The working default **COCO-SSD / TensorFlow.js** is a browser-native pretrained object detector. It is **not YOLO11n**. TensorFlow.js, COCO-SSD and its model weights are bundled locally. Camera and image data are processed locally and are not uploaded. The original Python program used YOLO11n and ByteTrack; this edition uses the same bounding-box intersection rule and object classes, but uses simple IoU tracking, not ByteTrack. Accuracy and performance differ.

The optional **YOLO11n / ONNX** engine can reuse your original weights:
1. With the original repository's trusted `two whiller safety/yolo11n.pt` available, install export dependencies in a virtual environment: `python -m pip install ultralytics onnx`.
2. Run `python scripts/export-yolo.py`. This exports a standard fixed 320×320 detection ONNX model to `web/model/yolo11n.onnx`.
3. Optional (for entirely local YOLO runtime): `npm run prepare:yolo-runtime` with internet access, then reload the app. Otherwise ONNX Runtime Web is obtained from a pinned CDN when choosing YOLO.
4. Select "YOLO11n (local ONNX model)" before starting a source.

The YOLO option requires the exact export described above; its decoder is unit-tested, but browser inference with your weights is not included in this bundle or verified. COCO-SSD is the recommended ready-to-demo engine. Do not claim the converted engine is ByteTrack.

## Restore browser assets if needed

Node.js 18+:
```sh
npm run prepare:assets
```

This retrieves pinned runtime versions and the official model manifest and all its shards. To avoid network requests at runtime, retain the prepared files in `web/vendor` when copying or deploying. The runtime falls back to those official CDN/model URLs only if the prepared manifest is missing. By default this package includes local assets.

## Tests
```sh
npm test
```
15 core logic tests cover class filtering, overlap, tracking IDs, alert episodes, demo behavior, ONNX output decoding, CSV and history validation.
For the optional UI smoke test, install Playwright Python and its Chromium browser, then run `python tests/browser_smoke.py`. The test uses the actual simulation flow; image and camera UI plumbing use a test detector, not the real model.

## Security before submitting

The public repository listing contains `two whiller safety/razorpay-keys.env`. **Do not publish this file.** If it contains real keys, revoke/rotate them immediately, remove it from Git tracking and coordinate removal from Git history; merely adding a .gitignore rule does not remove existing tracked secrets. No payment functionality or env file is needed by this web app.

## Safety disclaimer

Experimental computer-vision hackathon demonstration only. A 2D box intersection is not a validated collision prediction. No overlap does not imply safety. Do not operate this system while driving or rely on it to prevent an accident. It is not safety-certified.

## Repository layout

```
Road-Guard-AI/
  two whiller safety/       # Your original Python code (unchanged)
  web/
    index.html
    styles.css
    roadguard-core.js
    detectors.js
    app.js
    vendor/                # Bundled browser detector and weights
    _headers
  scripts/
    prepare-assets.mjs
    export-yolo.py
  tests/
    core.test.cjs
    browser_smoke.py
  netlify.toml
  package.json
  .gitignore
  README.md
```

Team: Devendra Singh Parihar (Government Engineering College, Modasa) · Devdhar Singh Rajput (Indus University).

Third-party licenses: `web/THIRD-PARTY-NOTICES.txt`.

## Verification of this delivered build

- 15/15 core tests passed (Node.js).
- Browser smoke checks passed: simulation alert, CSV download, local history persistence, clear, mobile width, local upload and camera lifecycle using a mock detector.
- Real COCO-SSD inference passed using a road-scene test image: 3 pedestrians and 1 vehicle detected, with all runtime/model requests served from the local web folder. Real device-camera accuracy and the optional original YOLO ONNX export were not verified.
