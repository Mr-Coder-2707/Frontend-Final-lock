import assert from "node:assert/strict";
import test from "node:test";
import {
  buildEffectiveSearchQuery,
  computeSourceDiff,
  detectSearchIntent,
} from "../src/lib/ai/search-intent.ts";

test("detects new Arabic and English search requests", () => {
  const ar = detectSearchIntent("ابحث عن أحدث تقنيات قياس الانبعاثات");
  assert.equal(ar.kind, "new_search");
  assert.equal(ar.isArabic, true);
  assert.match(ar.query, /أحدث تقنيات قياس الانبعاثات/);

  const en = detectSearchIntent("Search for Scope 3 industrial reporting standards");
  assert.equal(en.kind, "new_search");
  assert.equal(en.isArabic, false);
  assert.equal(en.query, "Scope 3 industrial reporting standards");
});

test("distinguishes re-search, expand sources, and refinement while preserving constraints", () => {
  const active = {
    query: "carbon footprint regulations",
    constraints: { region: "Egypt" },
  };

  const reSearch = detectSearchIntent("دور مرة تانية", active);
  assert.equal(reSearch.kind, "re_search");
  assert.equal(reSearch.query, "carbon footprint regulations");
  assert.equal(reSearch.constraints.region, "Egypt");

  const expand = detectSearchIntent("هات مصادر أكتر", active);
  assert.equal(expand.kind, "expand_sources");
  assert.equal(expand.constraints.region, "Egypt");

  const refine = detectSearchIntent("هات مصادر رسمية وركز على آخر سنة", active);
  assert.equal(refine.kind, "refine");
  assert.equal(refine.constraints.region, "Egypt");
  assert.equal(refine.constraints.sourceType, "official");
  assert.equal(refine.constraints.timeframe, "last year");

  const refineTopicRef = detectSearchIntent("ابحث عن الموضوع ده في مصر فقط", {
    query: "industrial energy audits",
    constraints: { sourceType: "academic" },
  });
  assert.equal(refineTopicRef.kind, "refine");
  assert.equal(refineTopicRef.query, "industrial energy audits");
  assert.equal(refineTopicRef.constraints.region, "Egypt");
  assert.equal(refineTopicRef.constraints.sourceType, "academic");
});

test("normal follow-up questions are not treated as unrelated new searches", () => {
  const active = { query: "CBAM Egypt cement", constraints: {} };
  const followUp = detectSearchIntent("هات تفاصيل أكتر عن النقطة التانية", active);
  assert.equal(followUp.kind, "follow_up");

  const normal = detectSearchIntent("إزاي أحسب انبعاثات الكهرباء؟", null);
  assert.equal(normal.kind, "none");
});

test("buildEffectiveSearchQuery and computeSourceDiff track newly discovered sources", () => {
  const effective = buildEffectiveSearchQuery("CBAM", {
    region: "Egypt",
    timeframe: "last year",
    sourceType: "official",
    excludeOld: true,
  });
  assert.match(effective, /CBAM/);
  assert.match(effective, /Egypt/);
  assert.match(effective, /last year/);
  assert.match(effective, /official/);

  const prev = [{ id: "1", index: 1, title: "A", url: "https://a.example", domain: "a.example" }];
  const next = [
    { id: "1", index: 1, title: "A", url: "https://a.example", domain: "a.example" },
    { id: "2", index: 2, title: "B", url: "https://b.example", domain: "b.example" },
  ];
  const diff = computeSourceDiff(prev, next);
  assert.equal(diff.newSourceCount, 1);
  assert.equal(diff.sources[0].isNew, false);
  assert.equal(diff.sources[1].isNew, true);
});
