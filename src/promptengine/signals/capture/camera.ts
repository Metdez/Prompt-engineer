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

/** Internal to capture: the live <video> plus a 64x48 grey sampler. Pixels never leave this module's callers. */
export interface FrameSource {
  frame: TexImageSource;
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
  return {
    frame: video,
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
