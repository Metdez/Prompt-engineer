import { MOTION_H, MOTION_W } from '../motion.ts';

export type Media = Pick<MediaDevices, 'enumerateDevices' | 'getUserMedia'>;

// Ideal constraints never throw on a camera that cannot match them.
export const VIDEO_CONSTRAINTS = { width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 15, max: 15 } };
// The loudness meter needs the raw level, so every browser audio processing step is off.
export const METER_AUDIO_CONSTRAINTS = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
export const FIRST_FRAME_MS = 3000;

/**
 * Opens the camera, or returns null when it cannot be used: no videoinput device,
 * NotAllowedError/SecurityError (denied), NotFoundError/OverconstrainedError (missing),
 * NotReadableError/AbortError (another app holds it). Never throws, never retries.
 */
export async function openCamera(media: Media, deviceId: string | null): Promise<MediaStream | null> {
  try {
    const devices = await media.enumerateDevices();
    if (!devices.some((d) => d.kind === 'videoinput')) return null;
    const video = deviceId ? { ...VIDEO_CONSTRAINTS, deviceId: { ideal: deviceId } } : VIDEO_CONSTRAINTS;
    return await media.getUserMedia({ video, audio: false });
  } catch {
    return null;
  }
}

// Windows share one origin, so a recording in the dictation panel can tell the Teach dialog in Settings to let go.
export const CAMERA_CHANNEL = 'pe.camera';
export function announceRecording(): void {
  try {
    const c = new BroadcastChannel(CAMERA_CHANNEL);
    c.postMessage('recording');
    c.close();
  } catch {
    // no BroadcastChannel: nothing else can be holding the camera
  }
}

/** While a recording runs, answers the Teach dialog's 'ask' with 'recording'. Returns the stop function. */
export function answerAsks(): () => void {
  try {
    const c = new BroadcastChannel(CAMERA_CHANNEL);
    c.onmessage = (e) => e.data === 'ask' && c.postMessage('recording');
    return () => c.close();
  } catch {
    return () => {};
  }
}

/** Stops every track. Never `track.enabled = false`: that keeps the camera (and its light) on. */
export function stopStream(stream: MediaStream | null): void {
  for (const track of stream?.getTracks() ?? []) track.stop();
}

// The on-screen preview while recording. The stream is the recording's own (never a copy), so it ends when
// capture stops its tracks; it is shown in a <video>, and never stored, drawn to a file or sent anywhere.
let preview: MediaStream | null = null;
const previewSubs = new Set<(s: MediaStream | null) => void>();
export function setPreview(stream: MediaStream | null): void {
  preview = stream;
  for (const cb of previewSubs) cb(stream);
}
/** Calls back now and on every change. Returns the unsubscribe function. */
export function subscribePreview(cb: (s: MediaStream | null) => void): () => void {
  previewSubs.add(cb);
  cb(preview);
  return () => {
    previewSubs.delete(cb);
  };
}

// The tracked hand for the same preview: 21 x,y pairs (0..1, un-mirrored), or null when no hand is found.
// Numbers only, kept in this window and never stored.
let previewHand: number[] | null = null;
const handSubs = new Set<(h: number[] | null) => void>();
export function setPreviewHand(landmarks: number[] | null): void {
  previewHand = landmarks;
  for (const cb of handSubs) cb(landmarks);
}
export function subscribePreviewHand(cb: (h: number[] | null) => void): () => void {
  handSubs.add(cb);
  cb(previewHand);
  return () => {
    handSubs.delete(cb);
  };
}

/** Internal to capture: the live <video> plus a 64x48 grey sampler. Pixels never leave this module's callers. */
export interface FrameSource {
  /** The current frame for MediaPipe. Reading it takes a fresh copy. */
  readonly frame: TexImageSource;
  ready(): boolean;
  gray(): Uint8Array;
  close(): void;
}

export function videoFrames(stream: MediaStream): FrameSource {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream; // un-mirrored: a mirrored input swaps Left/Right blendshapes and handedness
  void video.play().catch(() => {});
  const canvas = new OffscreenCanvas(MOTION_W, MOTION_H);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  // MediaPipe 1.5 (CPU) in Electron 43 finds no hand or face in a <video>, but does in a canvas copy
  // of the same frame (checked on a fake camera playing the owner's hand photos: 0/20 vs 20/20).
  const snap = new OffscreenCanvas(1, 1);
  const snapCtx = snap.getContext('2d')!;
  return {
    get frame() {
      if (snap.width !== video.videoWidth || snap.height !== video.videoHeight) {
        snap.width = video.videoWidth;
        snap.height = video.videoHeight;
      }
      snapCtx.drawImage(video, 0, 0);
      return snap;
    },
    ready: () => video.readyState >= 2 && video.videoWidth > 0,
    gray() {
      ctx.drawImage(video, 0, 0, MOTION_W, MOTION_H);
      const px = ctx.getImageData(0, 0, MOTION_W, MOTION_H).data;
      const out = new Uint8Array(MOTION_W * MOTION_H);
      for (let i = 0; i < out.length; i++) out[i] = (px[i * 4] * 77 + px[i * 4 + 1] * 150 + px[i * 4 + 2] * 29) >> 8;
      return out;
    },
    close() {
      video.pause();
      video.srcObject = null;
    },
  };
}
