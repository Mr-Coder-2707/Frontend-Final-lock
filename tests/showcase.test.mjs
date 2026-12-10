import test from "node:test";
import assert from "node:assert/strict";
import {
  getShowcaseDashboard,
  getShowcaseProduction,
  showcaseRecords,
  setShowcaseMode,
} from "../src/lib/showcase.ts";
import { requestAt } from "../src/lib/api/client.ts";

test("showcase records form a complete, internally consistent 24-month series", () => {
  assert.equal(showcaseRecords.length, 24);
  assert.equal(showcaseRecords[0].month, "2024-01");
  assert.equal(showcaseRecords.at(-1).month, "2025-12");
  for (const record of showcaseRecords) {
    assert.equal(
      record.total,
      record.fuel + record.process + record.electricity + record.transport + record.rawMaterials + record.waste,
    );
    assert.ok(record.energy > 0);
    assert.ok(record.output > 0);
  }
});

test("dashboard filters and aggregates the same illustrative records", () => {
  const year = getShowcaseDashboard("y2025", "monthly");
  const quarter = getShowcaseDashboard("y2024", "quarterly");
  assert.equal(year.months.count, 12);
  assert.equal(year.trend.points.length, 12);
  assert.equal(year.kpis.totalCo2, year.kpis.scope1 + year.kpis.scope2 + year.kpis.scope3);
  assert.equal(quarter.months.count, 12);
  assert.equal(quarter.trend.points.length, 4);
});

test("production filters respond to period and selected line", () => {
  const week = getShowcaseProduction(7);
  const month = getShowcaseProduction(30, "line-1");
  assert.equal(week.daily.length, 7);
  assert.equal(month.daily.length, 30);
  assert.ok(month.lines.find((line) => line.id === "line-1").energy > 0);
  assert.equal(month.lines.find((line) => line.id === "line-2").energy, 0);
});

test("showcase reads stay local and mutations require a connected backend", async () => {
  setShowcaseMode(true);
  try {
    const records = await requestAt("https://api.example.invalid", "/records");
    assert.equal(records.length, 24);
    await assert.rejects(
      requestAt("https://api.example.invalid", "/records/import", { method: "POST" }),
      (error) => error.code === "SHOWCASE_READ_ONLY" && error.status === 503,
    );
  } finally {
    setShowcaseMode(false);
  }
});
