/**
 * Pure PCM audio utilities for Google Gemini Live API (BidiGenerateContent).
 * - Input:  16 kHz, 16-bit signed little-endian, mono PCM (base64)
 * - Output: 24 kHz, 16-bit signed little-endian, mono PCM (base64)
 */

export const LIVE_INPUT_SAMPLE_RATE = 16_000;
export const LIVE_OUTPUT_SAMPLE_RATE = 24_000;

/**
 * Downsamples a Float32Array from `inputSampleRate` to `targetSampleRate`
 * using simple box-averaging linear resampling.
 */
export function downsampleFloat32(
  samples: Float32Array,
  inputSampleRate: number,
  targetSampleRate: number = LIVE_INPUT_SAMPLE_RATE,
): Float32Array {
  if (targetSampleRate >= inputSampleRate || samples.length === 0) {
    return samples;
  }
  const ratio = inputSampleRate / targetSampleRate;
  const outputLength = Math.floor(samples.length / ratio);
  const result = new Float32Array(outputLength);
  let offsetResult = 0;
  let offsetBuffer = 0;

  while (offsetResult < outputLength) {
    const nextOffsetBuffer = Math.min(samples.length, Math.round((offsetResult + 1) * ratio));
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer; i++) {
      accum += samples[i] ?? 0;
      count += 1;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult += 1;
    offsetBuffer = nextOffsetBuffer;
  }

  return result;
}

/**
 * Converts Float32 PCM samples [-1, 1] into base64-encoded 16-bit LE PCM
 * suitable for Gemini Live API `sendRealtimeInput({ audio })`.
 */
export function float32ToPcm16Base64(
  samples: Float32Array,
  inputSampleRate: number = LIVE_INPUT_SAMPLE_RATE,
): string {
  const resampled = downsampleFloat32(samples, inputSampleRate, LIVE_INPUT_SAMPLE_RATE);
  const buffer = new ArrayBuffer(resampled.length * 2);
  const view = new DataView(buffer);

  for (let i = 0; i < resampled.length; i++) {
    const clamped = Math.max(-1, Math.min(1, resampled[i] ?? 0));
    const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    view.setInt16(i * 2, int16, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Decodes base64-encoded 16-bit signed little-endian mono PCM (from Gemini
 * Live API 24 kHz output) into a Float32Array for Web Audio playback.
 */
export function pcm16Base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const byteLength = binary.length;
  const bytes = new Uint8Array(byteLength);
  for (let i = 0; i < byteLength; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const sampleCount = Math.floor(byteLength / 2);
  const view = new DataView(bytes.buffer);
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    out[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return out;
}

/**
 * Computes normalized RMS audio level [0, 1] for waveform/orb animation.
 */
export function computeRmsLevel(samples: Float32Array): number {
  if (!samples.length) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i] ?? 0;
    sumSq += s * s;
  }
  const rms = Math.sqrt(sumSq / samples.length);
  return Math.min(1, rms * 3.5);
}

/**
 * Computes a compact array of waveform bar levels [0.08, 1] from PCM samples.
 */
export function computeWaveformBars(samples: Float32Array, barCount: number = 24): number[] {
  if (!samples.length) return Array(barCount).fill(0.08);
  const blockSize = Math.max(1, Math.floor(samples.length / barCount));
  const bars: number[] = [];
  for (let b = 0; b < barCount; b++) {
    const start = b * blockSize;
    const end = Math.min(samples.length, start + blockSize);
    let sumSq = 0;
    const count = Math.max(1, end - start);
    for (let i = start; i < end; i++) {
      const s = samples[i] ?? 0;
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / count);
    bars.push(Math.max(0.08, Math.min(1, rms * 4.2)));
  }
  return bars;
}
