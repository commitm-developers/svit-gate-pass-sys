# Spike: Browser Camera Capture and QR Scan Proof of Concept

## 1. Library Recommendation

**Recommendation:** Keep **`html5-qrcode` (`^2.3.8`)** (already installed in `client/package.json`) using its headless `Html5Qrcode` class for QR scanning, and use native **`navigator.mediaDevices.getUserMedia`** (`useCamera` hook) for profile photo capture.

### Why `html5-qrcode` (`Html5Qrcode`)

| Option                             | iOS Safari (HTTPS)                                      | Android Chrome (HTTPS)                                       | Mid-Range Phone Perf                                | Bundle / Setup                              | Verdict                              |
| ---------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------- | ------------------------------------------- | ------------------------------------ |
| **`html5-qrcode` (`Html5Qrcode`)** | Supported (`playsInline` + `facingMode: "environment"`) | Supported (`BarcodeDetector` when available, ZXing fallback) | Good when restricted to `QR_CODE` only at `fps: 10` | Already installed (`^2.3.8`), zero new deps | **Recommended**                      |
| Native `BarcodeDetector`           | Not supported                                           | Supported                                                    | Best                                                | Zero bundle                                 | Cannot use alone (breaks iOS Safari) |
| `@zxing/browser`                   | Supported                                               | Supported                                                    | Good                                                | Requires adding a new dependency            | Redundant given `html5-qrcode`       |
| `jsQR`                             | Supported (manual canvas loop)                          | Supported                                                    | Higher JS CPU per frame                             | Requires manual loop + new dependency       | More boilerplate for worse perf      |

### Key Implementation Choices

1. **QR-only decoding (`Html5QrcodeSupportedFormats.QR_CODE`) + `fps: 10`:** Prevents scanning 1D barcode formats on every frame, keeping CPU and battery usage low on mid-range Android phones.
2. **Headless `Html5Qrcode` instead of `Html5QrcodeScanner`:** Lets us use our own UI kit (`Button`, `Input`), mobile-first layout, and manual pass-code fallback without fighting injected library styles.
3. **2-second scan debounce + auto-stop on decode:** Prevents duplicate API calls from consecutive video frames and immediately releases the camera stream.
4. **HTTPS / Secure Context Guard:** Both `useCamera` and `QrScanner` check `window.isSecureContext` and `navigator.mediaDevices?.getUserMedia`, showing actionable messages instead of failing silently.
5. **iOS Safari & Android Chrome Compatibility:**
   - Profile photo capture (`CameraCapture` / `useCamera`) sets `playsInline`, `muted`, `autoPlay`, calls `video.play()`, and falls back from `{ facingMode: { ideal: "user" } }` to `{ video: true }` on `OverconstrainedError`.
   - QR scanner requests `{ facingMode: "environment" }` so phones default to the rear camera.

## 2. Manual Device Verification Checklist (HTTPS)

- [ ] **Android Chrome (HTTPS):** Open `/student/profile`, tap **Open camera**, grant permission, capture photo, verify preview & **Retake photo**.
- [ ] **iOS Safari (HTTPS):** Open `/student/profile`, verify inline preview (no fullscreen hijack), capture photo, verify stream stops.
- [ ] **Mid-range phone (HTTPS):** Open `/security/scanner`, tap **Scan QR with camera**, scan a gate-pass QR code, confirm `onScan` fires once and camera stops; also test manual pass-code fallback.
