import test from "node:test";
import assert from "node:assert/strict";
import { socialProfiles, organizationSocialUrls } from "../src/lib/social-profiles.ts";
import { articles, editorialMetadata } from "../src/lib/public-editorial.ts";

test("official social links are unique and share links stay out of sameAs", () => {
  assert.equal(new Set(socialProfiles.map(p => p.id)).size, 4);
  assert.equal(organizationSocialUrls.length, 4);
  assert.ok(organizationSocialUrls.includes("https://www.facebook.com/Carbona.eg"));
  assert.ok(organizationSocialUrls.every(url => !url.includes("/share/")));
});

test("editorial pages have bilingual content and reciprocal canonical links", () => {
  assert.equal(new Set(articles.map(a => a.slug)).size, articles.length);
  for (const article of articles) {
    for (const locale of ["en", "ar"]) {
      assert.ok(article.body[locale].length);
      const metadata = editorialMetadata(locale, "news/" + article.slug, article.title[locale], article.summary[locale]);
      assert.equal(metadata.alternates.canonical, metadata.alternates.languages[locale]);
    }
  }
});
