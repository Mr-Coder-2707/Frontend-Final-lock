import test from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_SITE_URL = "https://www.carbona.example";
const { teamMetadata, teamStructuredData } = await import("../src/lib/team-seo.ts");

test("team metadata uses the canonical host and localized content", () => {
  for (const locale of ["en", "ar"]) {
    const metadata = teamMetadata(locale);
    const url = `https://www.carbona.example/${locale}/team`;
    assert.equal(metadata.alternates.canonical, url);
    assert.equal(metadata.openGraph.url, url);
    assert.equal(metadata.openGraph.images[0].url, "https://www.carbona.example/images/team/carbona-team-og.webp");
    assert.equal(metadata.twitter.images[0].url, metadata.openGraph.images[0].url);
    assert.equal(metadata.robots.index, true);
  }
});

test("team graph connects the published developer and breadcrumbs", () => {
  const { "@graph": graph } = teamStructuredData("en");
  const person = graph.find((node) => node["@type"] === "Person");
  const organization = graph.find((node) => node["@type"] === "Organization");
  const breadcrumbs = graph.find((node) => node["@type"] === "BreadcrumbList");
  assert.equal(person.name, "Mahmoud Sabry Elkhwass");
  assert.equal(person.jobTitle, "Full-Stack Developer");
  assert.equal(person.worksFor["@id"], organization["@id"]);
  assert.equal(organization.employee["@id"], person["@id"]);
  assert.equal(breadcrumbs.itemListElement[1].item, "https://www.carbona.example/en/team");
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(graph)));
});
