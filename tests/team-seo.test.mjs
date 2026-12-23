import test from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_SITE_URL = "https://www.carbona.example";
const { teamMetadata, teamStructuredData } = await import("../src/lib/team-seo.ts");
const { profileStructuredData, profileMetadata, personId } = await import("../src/lib/team-profile-seo.ts");
const { teamProfiles } = await import("../src/lib/team-profiles.ts");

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

test("team and profile graphs connect every named published member", () => {
  const { "@graph": graph } = teamStructuredData("en");
  const people = graph.filter((node) => node["@type"] === "Person");
  const organization = graph.find((node) => node["@type"] === "Organization");
  const breadcrumbs = graph.find((node) => node["@type"] === "BreadcrumbList");
  const list = graph.find((node) => node["@type"] === "ItemList");
  const named = teamProfiles.filter((profile) => profile.name && profile.role?.en);
  assert.equal(people.length, named.length);
  assert.equal(list.numberOfItems, named.length);
  for (const profile of named) {
    const person = people.find((node) => node["@id"] === personId(profile));
    assert.equal(person.name, profile.name);
    assert.equal(person.jobTitle, profile.role.en);
    assert.equal(person.worksFor["@id"], organization["@id"]);
    assert.ok(organization.member.some((member) => member["@id"] === person["@id"]));
    assert.equal(person.image.contentUrl, `https://www.carbona.example${profile.photo.src}`);
    for (const locale of ["en", "ar"]) {
      const profileGraph = profileStructuredData(locale, profile)["@graph"];
      assert.equal(profileGraph[0]["@type"], "ProfilePage");
      assert.equal(profileGraph[0].mainEntity["@id"], person["@id"]);
      assert.equal(profileGraph[2]["@id"], person["@id"]);
    }
  }
  for (const placeholder of teamProfiles.filter((profile) => !profile.name)) {
    assert.equal(profileMetadata("en", placeholder).robots.index, false);
  }
  assert.equal(breadcrumbs.itemListElement[1].item, "https://www.carbona.example/en/team");
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(graph)));
});
