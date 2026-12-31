import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

process.env.NEXT_PUBLIC_SITE_URL = "https://carbona.me";
const { aboutContent } = await import("../src/lib/about-content.ts");
const { aboutMetadata, aboutStructuredData } = await import("../src/lib/about-seo.ts");
const { buildCarbonaIdentityContext } = await import("../src/lib/server/carbona-identity.ts");

test("localized about pages have distinct metadata and reciprocal apex URLs", () => {
  for (const locale of ["en", "ar"]) {
    const meta = aboutMetadata(locale);
    assert.equal(meta.alternates.canonical, "https://carbona.me/" + locale + "/about");
    assert.equal(meta.alternates.languages.en, "https://carbona.me/en/about");
    assert.equal(meta.alternates.languages.ar, "https://carbona.me/ar/about");
    assert.equal(meta.openGraph.url, meta.alternates.canonical);
    assert.equal(meta.robots.index, true);
    assert.ok(meta.twitter.images[0].url.startsWith("https://carbona.me/"));
    assert.equal(aboutContent[locale].faq.length, 9);
  }
  assert.notEqual(aboutMetadata("en").title, aboutMetadata("ar").title);
});

test("about structured data connects the official entities and breadcrumbs", () => {
  for (const locale of ["en", "ar"]) {
    const graph = aboutStructuredData(locale)["@graph"];
    const org = graph.find((x) => x["@type"] === "Organization");
    const site = graph.find((x) => x["@type"] === "WebSite");
    const page = graph.find((x) => x["@type"] === "AboutPage");
    const crumbs = graph.find((x) => x["@type"] === "BreadcrumbList");
    assert.equal(org.name, "CARBONA");
    assert.equal(org.alternateName, "كربونة");
    assert.equal(page.about["@id"], org["@id"]);
    assert.equal(page.isPartOf["@id"], site["@id"]);
    assert.equal(crumbs.itemListElement[1].item, page.url);
    assert.doesNotThrow(() => JSON.parse(JSON.stringify(graph)));
  }
});

test("public knowledge is shared with the assistant and llms file uses apex links", () => {
  const context = buildCarbonaIdentityContext({ userQuery: "What is CARBONA?" });
  assert.ok(context.includes(aboutContent.en.definition));
  assert.ok(context.includes(aboutContent.ar.definition));
  const llms = readFileSync(new URL("../public/llms.txt", import.meta.url), "utf8");
  assert.ok(llms.includes("https://carbona.me/en/about"));
  assert.doesNotMatch(llms, /www\.carbona\.me/);
});
