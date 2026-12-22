// Run against a local production preview after building.
import assert from "node:assert/strict";
import sharp from "sharp";
import { findTeamProfile, profileName, profileSlug, teamProfiles } from "../src/lib/team-profiles.ts";

const base = process.env.PREVIEW_BASE_URL ?? "http://localhost:3100";
const decode = (value) => value.replaceAll("&amp;", "&").replaceAll("&quot;", '"').replaceAll("&#x27;", "'").replaceAll("&#39;", "'");
function attributes(tag) {
  return Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map((match) => [match[1], decode(match[2])]));
}
function metadata(html) {
  return [...html.matchAll(/<meta\b[^>]*>/g)].map(([tag]) => attributes(tag));
}
const sitemapResponse = await fetch(`${base}/sitemap.xml`);
assert.equal(sitemapResponse.status, 200);
const sitemap = decode(await sitemapResponse.text());
const images = [];
let count = 0;

for (const [index, profile] of teamProfiles.entries()) {
  const slug = profileSlug(profile);
  assert.equal(findTeamProfile(slug), profile);
  for (const locale of ["en", "ar"]) {
    const path = `/${locale}/team/${encodeURIComponent(slug)}`;
    const response = await fetch(base + path, { redirect: "manual" });
    assert.equal(response.status, 200, path);
    const html = await response.text();
    const metas = metadata(html);
    const meta = (key) => metas.find((item) => item.property === key || item.name === key)?.content;
    const links = [...html.matchAll(/<link\b[^>]*>/g)].map(([tag]) => attributes(tag));
    const canonical = links.find((link) => link.rel === "canonical")?.href;
    assert(canonical, `Missing canonical: ${path}`);
    const url = new URL(canonical);
    assert.equal(url.protocol, "https:");
    assert.equal(url.pathname, path);
    assert.equal(meta("og:url"), canonical);
    assert.equal(meta("og:type"), "profile");
    assert.equal(meta("og:title"), `${profileName(profile, index, locale)} | ${locale === "ar" ? "كربونة" : "CARBONA"}`);
    assert(meta("description") && meta("description") === meta("og:description"));
    assert.equal(meta("twitter:card"), "summary_large_image");
    assert.equal(meta("twitter:title"), meta("og:title"));
    assert.equal(meta("twitter:description"), meta("og:description"));
    assert.equal(meta("og:image:secure_url"), meta("og:image"));
    assert.equal(meta("twitter:image"), meta("og:image"));
    assert.equal(meta("og:image:type"), "image/png");
    assert.equal(meta("og:image:width"), "1200");
    assert.equal(meta("og:image:height"), "630");
    assert(meta("og:image:alt"));
    assert(!meta("robots")?.includes("noindex"));
    assert(html.includes("Share profile") || html.includes("مشاركة الملف"));
    for (const lang of ["en", "ar", "x-default"]) {
      const alternate = links.find((link) => link.rel === "alternate" && link.hrefLang === lang);
      assert(alternate, `Missing ${lang}: ${path}`);
      assert.equal(new URL(alternate.href).pathname, `/${lang === "x-default" ? "en" : lang}/team/${encodeURIComponent(slug)}`);
    }
    assert(sitemap.includes(`<loc>${canonical}</loc>`), `Missing sitemap entry: ${path}`);
    const imageUrl = new URL(meta("og:image"));
    assert.equal(imageUrl.origin, url.origin);
    assert.equal(imageUrl.pathname, `${path}/opengraph-image`);
    const imageResponse = await fetch(base + imageUrl.pathname + imageUrl.search, { redirect: "manual" });
    assert.equal(imageResponse.status, 200, `Image: ${path}`);
    assert(imageResponse.headers.get("content-type")?.startsWith("image/png"));
    const bytes = Buffer.from(await imageResponse.arrayBuffer());
    const imageInfo = await sharp(bytes).metadata();
    assert.equal(imageInfo.width, 1200);
    assert.equal(imageInfo.height, 630);
    assert(!images.some((previous) => previous.equals(bytes)), `Duplicate preview: ${path}`);
    images.push(bytes);
    const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])["@graph"];
    assert(graph.some((item) => item["@type"] === "Organization"));
    assert.equal(graph.some((item) => item["@type"] === "Person"), Boolean(profile.verified && profile.name));
    count++;
  }
}
for (const path of ["/en/team/unknown-profile", "/ar/team/unknown-profile", "/en/team/unknown-profile/opengraph-image"]) {
  assert.equal((await fetch(base + path, { redirect: "manual" })).status, 404, path);
}
console.log(`Validated ${count} profile pages and unique PNG previews, metadata, alternates, sitemap, and 404s.`);
