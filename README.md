# SafeDrive AI

**Real-time, privacy-first computer vision for driver monitoring — an experimental engineering prototype.**

![Version](https://img.shields.io/badge/version-2.1.0-0f766e) ![React](https://img.shields.io/badge/React-TypeScript-3178c6) ![MediaPipe](https://img.shields.io/badge/AI-MediaPipe-009688) ![Python](https://img.shields.io/badge/Python-OpenCV-3776ab)

[Portfolio](https://wanipranav.github.io/) · [Browser documentation](web/README.md) · [Releases](https://github.com/wanipranav/Safe-Drive/releases)

**Live demo:** GitHub Pages deployment is being prepared. The expected URL is `https://wanipranav.github.io/Safe-Drive/`.

## Overview

SafeDrive began as a Python/OpenCV desktop application and evolved into a browser-based monitoring prototype built with React, TypeScript and MediaPipe Face Landmarker. The browser edition processes webcam frames on the user's device, computes facial geometry signals and identifies sustained deviations from a personally calibrated baseline.

The project explores low-latency computer vision, client-side ML inference, time-based event detection, privacy-aware design and continuous delivery.

## Features

| Capability | Description |
| --- | --- |
| Facial landmark tracking | Real-time MediaPipe inference with GPU-to-CPU fallback |
| Eye and mouth monitoring | Eye aspect ratio and mouth aspect ratio; sustained closure and opening indicators |
| Head deviation | Relative head-position proxies, not measured gaze or head-pose angles |
| Personal calibration | Neutral-face baseline and Low, Standard and High sensitivity presets |
| Monitoring dashboard | Live readings, visual indicators and 60-second signal history |
| Audio controls | Adjustable volume and sound test |
| Session analytics | Event history, counts and local CSV export |
| Camera controls | Camera selection, fullscreen and camera shutdown |
| Privacy | No video uploads, external AI API or backend required; session data held locally |

## Architecture

```mermaid
flowchart LR
    A[Webcam permission] --> B[MediaPipe Face Landmarker]
    B --> C[Facial landmark geometry]
    C --> D[Calibration and sustained-event rules]
    C --> E[Rolling signal history]
    D --> F[Visual and audio alerts]
    D --> G[Session event history]
    G --> H[Local CSV export]
    E --> I[React dashboard]
    F --> I
    G --> I
```

### Design decisions

- **On-device inference:** browser-hosted model and WebAssembly assets keep camera processing local.
- **Sustained-event rules:** timing-based detection reduces sensitivity to brief changes such as ordinary blinks.
- **Personal calibration:** relative baselines help account for individual facial geometry; thresholds are experimental.
- **Graceful tracking loss:** missing landmarks are represented as unavailable measurements, rather than valid readings.
- **Repeatable builds:** model checksum verification, locked dependencies, TypeScript, ESLint and Vitest checks.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Browser application | React, TypeScript, Vite, CSS |
| Vision inference | MediaPipe Tasks Vision, WebAssembly |
| Detection and analytics | Landmark geometry, calibration, temporal rules, CSV |
| Desktop implementation | Python, OpenCV, Dlib, NumPy |
| Quality and delivery | Vitest, ESLint, TypeScript, GitHub Actions, GitHub Pages |

## Repository structure

```text
Safe-Drive/
├── face_detection.py           # Original Python implementation
├── web/
│   ├── public/models/          # Face landmarker model and provenance
│   ├── scripts/                # Model verification and WASM setup
│   ├── src/
│   │   ├── App.tsx             # Monitoring dashboard
│   │   ├── index.css           # Responsive interface
│   │   ├── monitoring.ts       # Detection and calibration logic
│   │   ├── monitoring.test.ts  # Detection unit tests
│   │   ├── analytics.ts        # Signal history and session export
│   │   └── analytics.test.ts    # Analytics unit tests
│   ├── package.json
│   └── vite.config.ts
└── .github/workflows/
    └── safedrive-pages.yml     # CI and Pages deployment
```

## Run locally

Install Node.js 24 LTS and Git, then:

```bash
git clone https://github.com/wanipranav/Safe-Drive.git
cd Safe-Drive/web
npm ci
npm run check
npm run dev
```

Open the URL printed by Vite (typically `http://localhost:5173/Safe-Drive/`). Grant camera permission and start monitoring while seated at a desk. Camera access requires localhost or HTTPS. For details on the original desktop implementation, see `face_detection.py` and the desktop assets in this repository.

## Testing and production build

```bash
npm audit
npm run check
npm run build
npm run preview
```

The check script runs TypeScript validation, ESLint and Vitest. The build verifies the bundled model checksum and prepares local WASM assets. The GitHub Actions workflow additionally audits dependencies at the high severity threshold, builds the site and deploys the artifact from `main` when Pages is enabled.

Manual validation includes webcam permissions, neutral calibration, ordinary blinking, sustained eye closure, mouth opening, head deviation, missing-face handling, audio controls, session export and camera shutdown. Device coverage and accuracy under varied lighting remain areas for further evaluation.

## Project evolution

| Milestone | Changes |
| --- | --- |
| Original desktop application | Python/OpenCV facial landmark monitoring and audio warnings |
| v2.0.0 | Browser-based monitoring, on-device inference, calibration and automated tests |
| v2.1.0 | Configurable monitoring, telemetry, session analytics and expanded tests |
| Deployment | GitHub Actions and GitHub Pages configuration |

See the [commit history](https://github.com/wanipranav/Safe-Drive/commits/main/) for the development history.

## Limitations and responsible use

SafeDrive is an experimental stationary demonstration, not a certified driver safety system, medical fatigue assessment or gaze tracker. Do not use or rely on it while driving. It does not establish that a person is safe to drive. Accuracy has not been validated across populations, devices, eyewear and lighting conditions. The project uses heuristic rules on model-derived landmarks; alerts are not diagnoses.

## Author

**Pranav Wani** — Software, Data and AI Engineering

[GitHub](https://github.com/wanipranav) · [LinkedIn](https://www.linkedin.com/in/pranavwani/) · [Portfolio](https://wanipranav.github.io/)
