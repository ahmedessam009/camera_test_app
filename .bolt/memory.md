# Project memory

## Product intent & audience

- App: "Camera Test Lab" — a mobile-first web app (Vite + React) for testers to verify phone camera capabilities: camera discovery, feature verification, guided capture tests, quality analysis, scoring, and bug report creation.
- Audience: device testers/QA who run quick or full camera test suites on their own phones; Android Chrome is the primary target.
- Core flows: guided test runner (quick/full), per-metric quality assessment with confidence levels, editable bug reports shared via native share sheet, configurable standards in Settings.
- Data persisted in Supabase (runs, results, samples, settings); privacy defaults to on-device storage/analysis.

## Brand personality & voice

- Honest and precise: never overstates what measurements mean; confidence levels and caveats are shown explicitly.
- Tester-respecting: supports review/edit before sharing, never sends automatically.
- Plain-language explanations paired with technical metrics; avoids definitive quality verdicts when scene/lighting makes results unreliable.

## Visual design & UX direction

- Mobile-first layout, designed for one-handed phone use; Tailwind CSS with lucide-react icons (no other UI/icon packages).
- Standard app shell: nav across nine screens (Home, Camera Inventory, Feature List, Test Plan, Test Runner, Sample Review, Results, Bug Report, Settings).
- Feature states labeled explicitly: verified / reported / not exposed / not tested — never treated as failure when unsupported.
- Guided runner UX: live preview, distance guidance (Too close / Good / Too far), automatic timing, Pass/Fail/Skip with notes and retry; app-detected errors shown separately from tester judgments.
- Results UX: score cards (startup, reliability, photo, video), timing vs. configurable thresholds, plain explanation of score computation, one-tap bug report on failures.
- Keep interface usable while tests run; large controls, accessible text, clear error messages.
- Clearly distinguish estimated / reported / measured / manually entered values.

## Decisions, constraints & rationale

- Web app via browser camera APIs: `getUserMedia` (preview), track capabilities (discovery), `ImageCapture`, `MediaRecorder` (video), canvas pixel analysis for quality — chosen because native Android APIs are unavailable; stated Android Chrome as minimum platform.
- Quality checks run on-device; photos stored downscaled; no AI training claims without labeled data.
- Camera access layer kept separate from test runner, quality analysis, scoring, and report generation (layered architecture for future platform support).
- Unsupported/unexposable items (aperture, sensor size, OIS, portrait/night modes) labeled "not exposed" and optionally "manually observed" — never guessed.
- Distance standards are configurable per camera type / lens / test technology (portrait, macro, main-camera detail); no single implied "correct" distance.
- Timing thresholds, scoring rules, and test standards all configurable in Settings.
- What can't be auto-detected or measured reliably requires manual tester input or reference charts; reference comparisons valid only when conditions match.
- Sharing via `navigator.share` (includes SMS) or clipboard copy; nothing auto-sends.

## Open questions & assumptions

- Assumed Android Chrome as primary platform; iOS/Safari support unverified.
- Video stabilization, audio capture testing, and dropped-frame detection are only partially feasible in-browser — measurement fidelity on-device needs real-device validation.
- Reference chart materials (resolution chart, color patches, baseline samples) are optional/planned; not yet confirmed as built-in assets.
- AI-based fault detection is designed-for (finding schema with confidence, region, explanation, confirm/reject) but not validated — needs labeled, consented examples.
- Where analysis/storage happens (on-device vs server) is a stated default (on-device, Supabase persistence) but user preference on data residency is unconfirmed.