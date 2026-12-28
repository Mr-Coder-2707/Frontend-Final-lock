import assert from "node:assert/strict";
import test from "node:test";
import {
  EXPERIMENTAL_AI_CREATOR_ATTRIBUTION,
  buildCarbonaIdentityContext,
  formatPublishedTeamDirectory,
  resolveTeamMembersByQuery,
} from "../src/lib/server/carbona-identity.ts";

test("experimental creator attribution is isolated and matches exact approved wording", () => {
  assert.equal(EXPERIMENTAL_AI_CREATOR_ATTRIBUTION.status, "experimental_pending_team_approval");
  assert.match(EXPERIMENTAL_AI_CREATOR_ATTRIBUTION.messageAr, /محمود صبري الخواص/);
  assert.match(EXPERIMENTAL_AI_CREATOR_ATTRIBUTION.messageAr, /في انتظار اعتماد باقي أعضاء فريق CARBONA/);
  assert.match(EXPERIMENTAL_AI_CREATOR_ATTRIBUTION.messageEn, /Mahmoud Sabry Elkhwass/);
});

test("resolves all Mahmoud Sabry name variations and reversed token order", () => {
  const queries = [
    "مين محمود صبري؟",
    "احكيلي عن محمود صبري الخواص.",
    "What does Mahmoud Sabry do at CARBONA?",
    "Tell me about Mahmoud Sabry Elkhwass",
    "محمود الخواص",
    "صبري محمود",
    "Mahmoud Elkhawas",
  ];
  for (const q of queries) {
    const res = resolveTeamMembersByQuery(q);
    assert.equal(res.status, "matched", `Expected match for: ${q}`);
    assert.equal(res.members.length, 1);
    assert.equal(res.members[0].id, "member-02");
  }
});

test("resolves ambiguous shared name Ibrahim without guessing", () => {
  for (const q of ["مين ابراهيم؟", "Tell me about Ibrahim"]) {
    const res = resolveTeamMembersByQuery(q);
    assert.equal(res.status, "ambiguous", `Expected ambiguous for: ${q}`);
    assert.equal(res.candidates.length, 2);
    const ids = res.candidates.map((c) => c.id).sort();
    assert.deepEqual(ids, ["member-01", "member-05"]);
  }
});

test("recognizes every published team member individually", () => {
  const cases = [
    ["Ibrahim Abdelaziz", "member-01"],
    ["ابراهيم عبدالعزيز", "member-01"],
    ["Mahmoud Sabry Elkhwass", "member-02"],
    ["محمود صبري الخواص", "member-02"],
    ["Mohamed Nabil", "member-03"],
    ["محمد نبيل", "member-03"],
    ["Abdo Zakaria", "member-04"],
    ["عبده زكريا", "member-04"],
    ["Ibrahim Tharwat", "member-05"],
    ["ابراهيم ثروت", "member-05"],
    ["Arwa Salah", "member-06"],
    ["أروى صلاح", "member-06"],
    ["Shams Mohamed", "member-07"],
    ["شمس محمد", "member-07"],
    ["Rehab Ibrahim", "member-08"],
    ["رحاب ابراهيم", "member-08"],
    ["Alaa Mohammed", "member-09"],
    ["آلاء محمد", "member-09"],
    ["Heba Allah Medhat", "member-10"],
    ["هبة الله مدحت", "member-10"],
    ["Tasnim Maher", "member-11"],
    ["تسنيم ماهر", "member-11"],
    ["Raheem Muhammed", "member-12"],
    ["رحيم محمد", "member-12"],
  ];
  for (const [query, expectedId] of cases) {
    const res = resolveTeamMembersByQuery(query);
    assert.equal(res.status, "matched", `Expected match for: ${query}`);
    assert.equal(res.members[0].id, expectedId, `Wrong member for: ${query}`);
  }
});

test("formatPublishedTeamDirectory includes real members and excludes empty placeholders", () => {
  const dir = formatPublishedTeamDirectory();
  assert.match(dir, /Ibrahim Abdelaziz/);
  assert.match(dir, /Mahmoud Sabry Elkhwass/);
  assert.match(dir, /Tasnim Maher/);
  assert.match(dir, /Raheem Muhammed/);
  assert.doesNotMatch(dir, /member-13|member-14|null/);
});

test("buildCarbonaIdentityContext injects verified Mahmoud profile on targeted query and distinguishes foundership", () => {
  const ctx = buildCarbonaIdentityContext({ userQuery: "احكيلي عن محمود صبري الخواص", mode: "text" });
  assert.match(ctx, /Matched Team Member Profile/);
  assert.match(ctx, /Full-Stack Developer/);
  assert.match(ctx, /PostgreSQL/);
  assert.match(ctx, /Verified current project contribution/);
  assert.match(ctx, /does not list a single individual founder/i);
  assert.doesNotMatch(ctx, /Published CARBONA Team Directory/);

  const ambiguousCtx = buildCarbonaIdentityContext({ userQuery: "مين إبراهيم؟", mode: "text" });
  assert.match(ambiguousCtx, /Ambiguous Name Match/);
  assert.match(ambiguousCtx, /Ibrahim Abdelaziz/);
  assert.match(ambiguousCtx, /Ibrahim Tharwat/);

  const voiceCtx = buildCarbonaIdentityContext({ mode: "voice" });
  assert.match(voiceCtx, /voice conversation/i);
  assert.match(voiceCtx, /Published CARBONA Team Directory/);
});
