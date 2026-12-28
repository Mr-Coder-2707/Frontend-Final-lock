import assert from "node:assert/strict";
import test from "node:test";
import { isVoiceExitCommand } from "../src/lib/ai/voice-exit.ts";

test("detects genuine Arabic voice exit commands and farewells", () => {
  const positives = [
    "سلام",
    "يلا سلام",
    "تمام سلام",
    "تمام شكرا يلا سلام",
    "مع السلامة",
    "اقفل الشات الصوتي",
    "انهِ المحادثة الصوتية",
    "انهي المحادثة الصوتية",
    "وقف الوضع الصوتي",
    "ارجع للشات العادي",
    "حول للشات النصي",
    "باي",
    "باي باي",
  ];
  for (const phrase of positives) {
    assert.equal(isVoiceExitCommand(phrase), true, `Expected exit for: ${phrase}`);
  }
});

test("detects genuine English voice exit commands and farewells", () => {
  const positives = [
    "Exit voice chat",
    "Close voice mode",
    "End the voice session",
    "Back to text chat",
    "Switch to normal chat",
    "Go back to text mode",
    "goodbye",
    "ok bye",
  ];
  for (const phrase of positives) {
    assert.equal(isVoiceExitCommand(phrase), true, `Expected exit for: ${phrase}`);
  }
});

test("never treats greetings or conversational uses of سلام as exit commands", () => {
  const negatives = [
    "السلام عليكم",
    "وعليكم السلام",
    "سلام عليكم ورحمة الله",
    "السلام عليكم يا كربونة ممكن تقولي انبعاثات المصنع كام",
    "يا سلام على المعلومة دي",
    "سلامتك",
    "ألف سلامة",
    "إيه هي الانبعاثات من النطاق الأول؟",
    "Who created you?",
    "مين فريق كربونة؟",
    "",
    "   ",
  ];
  for (const phrase of negatives) {
    assert.equal(isVoiceExitCommand(phrase), false, `Expected NON-exit for: ${phrase}`);
  }
});
