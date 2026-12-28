import assert from "node:assert/strict";
import test from "node:test";
import {
  LIVE_INPUT_SAMPLE_RATE,
  LIVE_OUTPUT_SAMPLE_RATE,
  computeRmsLevel,
  computeWaveformBars,
  downsampleFloat32,
  float32ToPcm16Base64,
  pcm16Base64ToFloat32,
} from "../src/lib/ai/live-audio.ts";

test("live audio constants match Gemini Live API PCM specs", () => {
  assert.equal(LIVE_INPUT_SAMPLE_RATE, 16_000);
  assert.equal(LIVE_OUTPUT_SAMPLE_RATE, 24_000);
});

test("downsampleFloat32 halves length when downsampling 32kHz -> 16kHz", () => {
  const input = new Float32Array(320).fill(0.5);
  const output = downsampleFloat32(input, 32_000, 16_000);
  assert.equal(output.length, 160);
  assert.ok(Math.abs(output[0] - 0.5) < 0.001);
});

test("PCM16 base64 round-trip preserves waveform within quantization tolerance", () => {
  const samples = new Float32Array([0, 0.25, -0.5, 0.9, -0.9, 1, -1]);
  const encoded = float32ToPcm16Base64(samples, 16_000);
  assert.equal(typeof encoded, "string");
  assert.ok(encoded.length > 0);

  const decoded = pcm16Base64ToFloat32(encoded);
  assert.equal(decoded.length, samples.length);
  for (let i = 0; i < samples.length; i++) {
    assert.ok(Math.abs(decoded[i] - samples[i]) < 0.001);
  }
});

test("computeRmsLevel and computeWaveformBars return bounded values", () => {
  const silent = new Float32Array(240);
  assert.equal(computeRmsLevel(silent), 0);
  const silentBars = computeWaveformBars(silent, 24);
  assert.equal(silentBars.length, 24);
  assert.ok(silentBars.every((v) => v >= 0.08 && v <= 1));

  const loud = new Float32Array(240).fill(0.8);
  assert.equal(computeRmsLevel(loud), 1);
  const loudBars = computeWaveformBars(loud, 24);
  assert.equal(loudBars.length, 24);
  assert.ok(loudBars.every((v) => v === 1));
});
