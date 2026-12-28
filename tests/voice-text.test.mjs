import assert from "node:assert/strict";
import test from "node:test";
import {
  detectTextLanguage,
  extractSpeakableChunks,
  pickBestVoice,
  resolveRecognitionLang,
  sanitizeForSpeech,
} from "../src/lib/ai/voice-text.ts";

test("sanitizeForSpeech strips markdown and fenced carbona-data blocks", () => {
  const input = [
    "### Summary",
    "Total emissions are **1,250.45 tCO₂e** for Scope 1 & 2.",
    "```carbona-data",
    '{"type":"kpis","items":[{"label":"Total","value":"1250.45"}]}',
    "```",
    "See [GHG Protocol](https://ghgprotocol.org) for details.",
  ].join("\n");

  const output = sanitizeForSpeech(input);
  assert.ok(!output.includes("carbona-data"));
  assert.ok(!output.includes("kpis"));
  assert.ok(!output.includes("https://"));
  assert.ok(!output.includes("**"));
  assert.ok(output.includes("1,250.45 tonnes of CO2 equivalent"));
  assert.ok(output.includes("GHG Protocol"));
});

test("sanitizeForSpeech strips trailing unclosed fenced block", () => {
  const input = "Here is the result.\n```carbona-data\n{\"type\":\"chart\"";
  const output = sanitizeForSpeech(input);
  assert.equal(output, "Here is the result.");
});

test("extractSpeakableChunks never splits inside decimal numbers", () => {
  const result = extractSpeakableChunks(
    "Your total emissions reached 1,250.45 tonnes of CO2 equivalent. That is up 3.2% year over year.",
  );
  assert.equal(result.chunks.length, 2);
  assert.equal(
    result.chunks[0],
    "Your total emissions reached 1,250.45 tonnes of CO2 equivalent.",
  );
  assert.equal(result.chunks[1], "That is up 3.2% year over year.");
  assert.equal(result.remainder, "");
  assert.equal(result.inCodeFence, false);
});

test("extractSpeakableChunks skips streamed fenced JSON blocks across deltas", () => {
  const delta1 = extractSpeakableChunks("Summary is ready. ```carbona-data\n{\"type\":\"bar\",\n", false);
  assert.deepEqual(delta1.chunks, ["Summary is ready."]);
  assert.equal(delta1.inCodeFence, true);
  assert.equal(delta1.remainder, "");

  const delta2 = extractSpeakableChunks("\"data\":[1,2,3]}\n", delta1.inCodeFence);
  assert.deepEqual(delta2.chunks, []);
  assert.equal(delta2.inCodeFence, true);

  const delta3 = extractSpeakableChunks("``` Next point is clear and concise.", delta2.inCodeFence);
  assert.equal(delta3.inCodeFence, false);
  assert.deepEqual(delta3.chunks, ["Next point is clear and concise."]);
  assert.equal(delta3.remainder, "");
});

test("extractSpeakableChunks handles Arabic punctuation and mixed text", () => {
  const result = extractSpeakableChunks(
    "إجمالي الانبعاثات في Scope 1 هو 450.5 طن؟ نعم، هذه هي النتيجة الحالية؛ هل تريد مقارنة؟",
  );
  // First two complete clauses emit immediately; the final short clause stays buffered until stream end
  assert.equal(result.chunks.length, 2);
  assert.ok(result.chunks[0].includes("450.5"));
  assert.equal(result.remainder.trim(), "هل تريد مقارنة؟");
  assert.equal(result.inCodeFence, false);
});

test("detectTextLanguage detects Arabic and English accurately", () => {
  assert.equal(detectTextLanguage("ما هي انبعاثات النطاق الأول Scope 1؟"), "ar");
  assert.equal(detectTextLanguage("What are my Scope 2 electricity emissions?"), "en");
  assert.equal(detectTextLanguage("12345"), "en");
});

test("resolveRecognitionLang resolves auto to ar-EG for Arabic locale", () => {
  assert.equal(resolveRecognitionLang("auto", "ar"), "ar-EG");
  assert.equal(resolveRecognitionLang("auto", "en"), "en-US");
  assert.equal(resolveRecognitionLang("ar-SA", "en"), "ar-SA");
  assert.equal(resolveRecognitionLang("en-GB", "ar"), "en-GB");
});

test("pickBestVoice prefers ar-EG over other Arabic voices", () => {
  const voices = [
    { name: "Arabic Saudi", lang: "ar-SA", voiceURI: "ar-sa-1" },
    { name: "Arabic Egypt", lang: "ar-EG", voiceURI: "ar-eg-1" },
    { name: "Google US English", lang: "en-US", voiceURI: "en-us-1" },
  ];
  assert.equal(pickBestVoice(voices, "ar")?.voiceURI, "ar-eg-1");
  assert.equal(pickBestVoice(voices, "en")?.voiceURI, "en-us-1");
  assert.equal(pickBestVoice(voices, "ar", "ar-sa-1")?.voiceURI, "ar-sa-1");
});
