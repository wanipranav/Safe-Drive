# SafeDrive AI — browser monitoring prototype

A React + TypeScript computer vision application that runs MediaPipe Face Landmarker on-device. The separate original Python/OpenCV implementation remains in the parent repository.

## What it does

- Starts a user-selected webcam with permission, draws facial landmarks, and calibrates to a neutral face.
- Computes eye aspect ratio, mouth aspect ratio, and relative head-position proxies; flags sustained changes with configurable sensitivity and audio/visual indicators.
- Shows a rolling 60-second history, bounded session event log, counts and CSV export. Missing tracking breaks chart lines. Charts use fixed, clipped display scales; live readings retain their raw values.
- Loads local model/WASM assets; attempts GPU inference with CPU fallback. Stops the camera when the tab becomes hidden or the user stops monitoring.
- No backend, external AI API, or transmission of camera frames by this application. Session data stays in memory until a new session or refresh; CSV is explicitly downloaded by the user.

**Experimental stationary demo only.** This is not a validated driver safety system, medical fatigue assessment or gaze tracker. Never rely on its alerts while driving. Use only at a desk. Accuracy has not been established across devices, faces, glasses or lighting conditions.

## Architecture

```mermaid
flowchart LR
  A[Webcam with permission] --> B[MediaPipe Face Landmarker]
  B --> C[Landmark geometry]
  C --> D[Personal calibration and sustained-event rules]
  D --> E[Dashboard and audio indicators]
  C --> F[60-second signal history]
  D --> G[Session event log]
  G --> H[Local CSV download]
```

## Development

Node 24 LTS recommended. From the repository root:

```sh
cd web
npm ci
npm audit
npm run check
npm run build
npm run dev
```

Open the URL printed by Vite (typically `http://localhost:5173/Safe-Drive/`). The repository-specific base path also applies during development. Run `npm run preview` to test the built application. Camera access requires HTTPS or localhost. See `public/models/README.md` for model provenance. Do not delete the committed model or the setup script.

## Testing

`npm run check` runs TypeScript, ESLint and Vitest. Test real camera, calibration, ordinary blinks, sustained closure/mouth opening/head deviation, missing tracking, sensitivity changes, audio at zero/nonzero volume, camera switching after stopping, CSV export, fullscreen, tab hiding and permission denial. Test at a desk, on multiple browsers and mobile devices. The sensitivity presets are exploratory and do not represent clinically validated thresholds.

## Deployment

In the **Safe-Drive** repository (not the portfolio), go to Settings → Pages and select GitHub Actions. Commit `.github/workflows/safedrive-pages.yml`, the Vite configuration, source files and updated package lockfile. The workflow runs checks, security audit (high/critical threshold), builds `web/dist`, and deploys from `main`. Expected URL after successful deployment: `https://wanipranav.github.io/Safe-Drive/`.
