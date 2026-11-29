// Face scanning for HR — shared by the public check-in page (pms/hr/index.html: scan → who is it → check in / out) and the manager's
// face enrollment (HR → Staff → Enroll face: front, left, right, up, down). face-api (vladmandic) runs in the phone; the server decides.
//
// Fast and forgiving on cheap phones:
//  · the models load in the background as soon as the page opens (and are warmed up once), so the scan starts at once
//  · only the middle of the picture — the oval the person sees — is searched, scaled to a small square: faster, and the face is bigger in it
//  · dark pictures are brightened before the search (canvas filter, or pixel by pixel where the browser has no filter); the page can
//    also turn the screen around the oval white, as a light on the face (lightOn)
//  · the detector gets more lenient (lower score, bigger input) the longer it finds nothing
//  · the blink is measured against the person's own open-eye size (small eyes, glasses, dim light) and "blink slowly" is asked for,
//    so a phone that only manages a few frames a second still sees it

export const FACE = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.13';
let fa = null, loading = null;

/** face-api with the three models (detector, 68 landmarks, recogniser); onProgress(0…1) */
export function loadFace(onProgress) {
    if (fa) { onProgress?.(1); return Promise.resolve(fa); }
    if (!loading) loading = (async () => {
        const m = await import(/* @vite-ignore */ `${FACE}/dist/face-api.esm.js`);
        const parts = ['tinyFaceDetector', 'faceLandmark68Net', 'faceRecognitionNet'];
        for (let i = 0; i < parts.length; i++) { await m.nets[parts[i]].loadFromUri(`${FACE}/model/`); loadFace.progress = (i + 1) / parts.length; loadFace.listeners.forEach(f => f(loadFace.progress)); }
        // warm-up: the first run compiles the shaders (a second or two on a slow phone) — do it now, not while the person waits
        try { const c = document.createElement('canvas'); c.width = c.height = 160; c.getContext('2d').fillRect(0, 0, 160, 160); await m.detectSingleFace(c, new m.TinyFaceDetectorOptions({ inputSize: 160 })).withFaceLandmarks().withFaceDescriptor(); } catch { /* fine */ }
        fa = m; return m;
    })().catch(e => { loading = null; throw e; });
    if (onProgress) { loadFace.listeners.add(onProgress); onProgress(loadFace.progress || 0); loading.finally(() => loadFace.listeners.delete(onProgress)); }
    return loading;
}
loadFace.listeners = new Set(); loadFace.progress = 0;

/** The front camera, with fallbacks for old phones; continuous exposure / focus where the camera allows it. */
export async function openCamera(video) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('camera');
    const tries = [
        { video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }, audio: false },
        { video: { facingMode: 'user' }, audio: false },
        { video: true, audio: false },
    ];
    let s = null, err = null;
    for (const c of tries) { try { s = await navigator.mediaDevices.getUserMedia(c); break; } catch (e) { err = e; if (e?.name === 'NotAllowedError') break; } }
    if (!s) throw err || new Error('camera');
    const tr = s.getVideoTracks()[0];
    try {
        const caps = tr.getCapabilities?.() || {}, adv = {};
        if (caps.exposureMode?.includes('continuous')) adv.exposureMode = 'continuous';
        if (caps.whiteBalanceMode?.includes('continuous')) adv.whiteBalanceMode = 'continuous';
        if (caps.focusMode?.includes('continuous')) adv.focusMode = 'continuous';
        if (Object.keys(adv).length) await tr.applyConstraints({ advanced: [adv] });
    } catch { /* not all cameras */ }
    video.setAttribute('playsinline', ''); video.muted = true; video.srcObject = s;
    await video.play().catch(() => { });
    if (!video.videoWidth) await new Promise(r => { video.onloadedmetadata = r; setTimeout(r, 3000); });
    return s;
}
export const stopCamera = (s) => s?.getTracks().forEach(t => t.stop());

let filterOk = null;   // does this browser brighten through ctx.filter? (old Safari ignores it)
function canFilter() {
    if (filterOk != null) return filterOk;
    try {
        const c = document.createElement('canvas'); c.width = c.height = 2; const x = c.getContext('2d');
        const src = document.createElement('canvas'); src.width = src.height = 2; const sx = src.getContext('2d'); sx.fillStyle = 'rgb(60,60,60)'; sx.fillRect(0, 0, 2, 2);
        x.filter = 'brightness(2)'; x.drawImage(src, 0, 0); filterOk = x.getImageData(0, 0, 1, 1).data[0] > 90;
    } catch { filterOk = false; }
    return filterOk;
}

const S = 320;   // the square the face is searched in
/** Grabs the middle of the camera picture (the oval), brightened when dark: { canvas, luma (0–255 before), gain } */
export function makeFramer(video) {
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
    const sm = document.createElement('canvas'), sx = sm.getContext('2d', { willReadFrequently: true });
    cv.width = cv.height = S; sm.width = sm.height = 24;
    let luma = 128, gain = 1;
    return () => {
        const w = video.videoWidth, h = video.videoHeight;
        if (!w || !h) return null;
        const side = Math.round(Math.min(w, h) * 0.9), x = Math.round((w - side) / 2), y = Math.max(0, Math.round((h - side) / 2 - (h > w ? side * 0.05 : 0)));
        sx.drawImage(video, x, y, side, side, 0, 0, 24, 24);
        const d = sx.getImageData(0, 0, 24, 24).data; let L = 0;
        for (let i = 0; i < d.length; i += 4) L += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        luma = luma * 0.6 + (L / (d.length / 4)) * 0.4;
        gain = luma < 30 ? 2.8 : luma < 55 ? 2.1 : luma < 80 ? 1.6 : luma < 105 ? 1.25 : 1;
        if (gain > 1 && canFilter()) { ctx.filter = `brightness(${gain}) contrast(${gain > 2 ? 1.3 : 1.12})`; ctx.drawImage(video, x, y, side, side, 0, 0, S, S); ctx.filter = 'none'; }
        else {
            ctx.drawImage(video, x, y, side, side, 0, 0, S, S);
            if (gain > 1) { const im = ctx.getImageData(0, 0, S, S), p = im.data; for (let i = 0; i < p.length; i += 4) { p[i] = Math.min(255, p[i] * gain); p[i + 1] = Math.min(255, p[i + 1] * gain); p[i + 2] = Math.min(255, p[i + 2] * gain); } ctx.putImageData(im, 0, 0); }
        }
        return { canvas: cv, luma, gain };
    };
}

const mean = (pts) => pts.reduce((a, p) => ({ x: a.x + p.x / pts.length, y: a.y + p.y / pts.length }), { x: 0, y: 0 });
/** Head turn from the 68 landmarks: yaw (sideways, ~0 straight), pitch (nose between the eyes and the mouth, ~0.5–0.65 straight) */
export function pose(lm) {
    const p = lm.positions, le = mean(p.slice(36, 42)), re = mean(p.slice(42, 48)), nose = p[30], mo = mean(p.slice(48, 68));
    const eye = { x: (le.x + re.x) / 2, y: (le.y + re.y) / 2 }, ed = Math.hypot(re.x - le.x, re.y - le.y) || 1;
    return { yaw: (nose.x - eye.x) / ed, pitch: (nose.y - eye.y) / ((mo.y - eye.y) || 1) };
}
const ear1 = (e) => { const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y); return (d(e[1], e[5]) + d(e[2], e[4])) / (2 * d(e[0], e[3]) || 1); };
export const ear = (lm) => (ear1(lm.getLeftEye()) + ear1(lm.getRightEye())) / 2;

/** Blink against the person's own open eyes: feed ear() each frame → 'open' | 'closed' | 'blink' (once, when the eyes open again) */
export function blinker() {
    let base = 0, n = 0, closed = false;
    return (e) => {
        if (!closed) { base = n < 4 ? (base * n + e) / (n + 1) : base * 0.85 + e * 0.15; n++; }
        if (n < 4) return 'open';
        if (!closed && e < base * 0.74) { closed = true; return 'closed'; }
        if (closed && e > base * 0.86) { closed = false; return 'blink'; }
        return closed ? 'closed' : 'open';
    };
}

/** Where the face is in the scan square: 'none' | 'far' | 'near' | 'left' | 'right' | 'up' | 'down' | 'ok' (in the person's own view, the picture is mirrored) */
export function placement(box) {
    if (!box) return 'none';
    const w = box.width / S, cx = (box.x + box.width / 2) / S, cy = (box.y + box.height / 2) / S;
    if (w < 0.3) return 'far';
    if (w > 0.82) return 'near';
    if (cx < 0.32) return 'left';    // the picture is raw, the screen a mirror: raw-left shows on the right, so they move to their left
    if (cx > 0.68) return 'right';
    if (cy < 0.3) return 'down';
    if (cy > 0.72) return 'up';
    return 'ok';
}

/**
 * The scan loop: calls onFrame({ face, place, luma, gain, pose, ear, score, ms }) after each look, as fast as the phone allows;
 * stop() ends it. withDescriptor(frameResult) gets the 128-number face descriptor of the current frame.
 */
export function scanLoop(m, video, onFrame) {
    const frame = makeFramer(video);
    let stop = false, missed = 0, t0 = Date.now();
    (async () => {
        while (!stop) {
            const t = performance.now(), f = frame();
            if (!f) { await new Promise(r => setTimeout(r, 80)); continue; }
            // more lenient the longer nothing is found (bad camera, dim light, small face)
            const opt = new m.TinyFaceDetectorOptions({ inputSize: missed > 25 ? 320 : 224, scoreThreshold: f.gain > 1.5 || missed > 12 ? 0.32 : 0.45 });
            let r = null;
            try { r = await m.detectSingleFace(f.canvas, opt).withFaceLandmarks(); } catch { r = null; }
            if (stop) break;
            missed = r ? 0 : missed + 1;
            const res = { face: r, canvas: f.canvas, luma: f.luma, gain: f.gain, place: placement(r?.detection.box), pose: r ? pose(r.landmarks) : null, ear: r ? ear(r.landmarks) : null,
                score: r?.detection.score || 0, ms: performance.now() - t, waited: Date.now() - t0, missed };
            try { await onFrame(res); } catch (e) { console.warn('face scan frame', e); }   // one bad frame must never stop the scan
            await new Promise(x => setTimeout(x, 15));
        }
    })();
    return { stop: () => { stop = true; } };
}
/** The descriptor of the face in this scan square (null when no face) */
export async function describe(m, canvas) {
    // (face-api tasks are thenables without .catch — wrap in try)
    let r = null;
    try { r = await m.detectSingleFace(canvas, new m.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.25 })).withFaceLandmarks().withFaceDescriptor(); } catch { r = null; }
    return r ? { descriptor: Array.from(r.descriptor, x => Math.round(x * 1e5) / 1e5), score: r.detection.score } : null;
}
/** A JPEG of the scan square (the face, brightened when it was dark) */
export const snap = (canvas, size = 240, q = 0.72) => { const c = document.createElement('canvas'); c.width = c.height = size; c.getContext('2d').drawImage(canvas, 0, 0, size, size); return c.toDataURL('image/jpeg', q); };

/** Spoken-style hints for a scan state, Bangla + English */
export const HINT = {
    none: ['মুখ ডিম্বাকৃতির ভেতরে আনুন', 'Put your face inside the oval'],
    far: ['আরও কাছে আসুন', 'Come closer'],
    near: ['একটু পিছনে যান', 'Move back a little'],
    left: ['একটু বাঁ দিকে সরুন', 'Move a little to your left'],
    right: ['একটু ডান দিকে সরুন', 'Move a little to your right'],
    up: ['ফোন একটু নিচে নামান', 'Lower the phone a little'],
    down: ['ফোন একটু উপরে তুলুন', 'Raise the phone a little'],
    dark: ['আলো কম — আলোর দিকে মুখ করুন', 'Too dark — face a light'],
    still: ['স্থির থাকুন…', 'Hold still…'],
    blink: ['ধীরে চোখের পলক ফেলুন 👁️', 'Now BLINK slowly 👁️'],
    turn: ['সোজা ক্যামেরার দিকে তাকান', 'Look straight at the camera'],
    ok: ['ঠিক আছে ✓', 'Got it ✓'],
};
