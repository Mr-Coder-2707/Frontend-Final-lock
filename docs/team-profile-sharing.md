# Team profile sharing

The first two records contain supplied profile information for Ibrahim Abdelaziz and Mahmoud Sabry Elkhwass. Ibrahim’s name spelling and slug come from the LinkedIn URL and await confirmation. Mahmoud’s tagline, biography, skills, brand and portrait are included. The remaining 12 records are placeholders. Update records in `src/lib/team-profiles.ts` with verified information before promoting the links. Set `verified: true` only for a verified identity. Store approved portraits under `public/` and set `photo.src` to its root-relative path and `photo.alt` to a description. Supply localized roles and biographies where available. Person JSON-LD is emitted only for verified named records.

The optional `slug` controls the public URL. Keep published slugs stable. The existing site URL configuration supplies the HTTPS origin. The current default is `https://www.carbona.me`.

## Preview testing

1. Build with `npx next build --webpack` and start with `npx next start -p 3100`.
2. Run `node --experimental-strip-types tests/team-profile-preview.mjs`. Set `PREVIEW_BASE_URL` to test another local preview. The script checks all 28 HTML responses, metadata, canonical and language alternates, image responses and dimensions, uniqueness, structured data, sitemap entries and invalid slugs.
3. Open each profile in a browser and select Share profile. Desktop copies the canonical language-specific URL. On a supported touch device, the native share sheet opens. Check the copied confirmation or native share destination.
4. After an approved deployment, enter a public URL in the [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/). Inspect the scraped title, description and image, then use **Scrape Again** after changes. [Meta’s sharing guide](https://developers.facebook.com/docs/sharing/webmasters/) explains the debugger.
5. Inspect the URL in an Open Graph preview tool or view its HTML source. In WhatsApp, paste the public URL into a test conversation you control and inspect the preview before sending. WhatsApp may retain cached previews. Increment `PROFILE_IMAGE_VERSION` in `src/lib/team-profile-seo.ts` when the image changes to give the image a new URL. Preview refresh timing is controlled by the platform.

External Facebook and WhatsApp checks require publicly reachable deployed URLs. Localhost cannot be scraped by those services. No deployment or external messages were sent during this work.

## Local validation results

The Webpack production build passed. All 28 language-specific pages and their 28 distinct PNG images returned HTTP 200 in the production preview. The automated checks passed for titles, descriptions, Open Graph and Twitter tags, HTTPS canonicals, language alternates, 1200 × 630 image dimensions, structured data, sitemap entries and invalid-slug 404 responses. Browser checks confirmed copy feedback on all 28 pages and visually confirmed the Arabic image layout.

Native mobile sharing, Facebook’s live scrape and WhatsApp’s actual preview remain to be checked on a supported device and a publicly deployed environment.

## Profile URL inventory

These URLs use the existing default canonical origin. Ibrahim’s biography and identity confirmation remain outstanding. Mahmoud’s profile uses the supplied information. The remaining 12 records lack member information and portraits.

| Profile URL | Open Graph image URL |
| --- | --- |
| <https://www.carbona.me/en/team/ibrahim-abdelaziz> | <https://www.carbona.me/en/team/ibrahim-abdelaziz/opengraph-image?v=1> |
| <https://www.carbona.me/ar/team/ibrahim-abdelaziz> | <https://www.carbona.me/ar/team/ibrahim-abdelaziz/opengraph-image?v=1> |
| <https://www.carbona.me/en/team/mahmoud-sabry-elkhwass> | <https://www.carbona.me/en/team/mahmoud-sabry-elkhwass/opengraph-image?v=1> |
| <https://www.carbona.me/ar/team/mahmoud-sabry-elkhwass> | <https://www.carbona.me/ar/team/mahmoud-sabry-elkhwass/opengraph-image?v=1> |
| <https://www.carbona.me/en/team/member-03> | <https://www.carbona.me/en/team/member-03/opengraph-image?v=1> |
| <https://www.carbona.me/ar/team/member-03> | <https://www.carbona.me/ar/team/member-03/opengraph-image?v=1> |
| <https://www.carbona.me/en/team/member-04> | <https://www.carbona.me/en/team/member-04/opengraph-image?v=1> |
| <https://www.carbona.me/ar/team/member-04> | <https://www.carbona.me/ar/team/member-04/opengraph-image?v=1> |
| <https://www.carbona.me/en/team/member-05> | <https://www.carbona.me/en/team/member-05/opengraph-image?v=1> |
| <https://www.carbona.me/ar/team/member-05> | <https://www.carbona.me/ar/team/member-05/opengraph-image?v=1> |
| <https://www.carbona.me/en/team/member-06> | <https://www.carbona.me/en/team/member-06/opengraph-image?v=1> |
| <https://www.carbona.me/ar/team/member-06> | <https://www.carbona.me/ar/team/member-06/opengraph-image?v=1> |
| <https://www.carbona.me/en/team/member-07> | <https://www.carbona.me/en/team/member-07/opengraph-image?v=1> |
| <https://www.carbona.me/ar/team/member-07> | <https://www.carbona.me/ar/team/member-07/opengraph-image?v=1> |
| <https://www.carbona.me/en/team/member-08> | <https://www.carbona.me/en/team/member-08/opengraph-image?v=1> |
| <https://www.carbona.me/ar/team/member-08> | <https://www.carbona.me/ar/team/member-08/opengraph-image?v=1> |
| <https://www.carbona.me/en/team/member-09> | <https://www.carbona.me/en/team/member-09/opengraph-image?v=1> |
| <https://www.carbona.me/ar/team/member-09> | <https://www.carbona.me/ar/team/member-09/opengraph-image?v=1> |
| <https://www.carbona.me/en/team/member-10> | <https://www.carbona.me/en/team/member-10/opengraph-image?v=1> |
| <https://www.carbona.me/ar/team/member-10> | <https://www.carbona.me/ar/team/member-10/opengraph-image?v=1> |
| <https://www.carbona.me/en/team/member-11> | <https://www.carbona.me/en/team/member-11/opengraph-image?v=1> |
| <https://www.carbona.me/ar/team/member-11> | <https://www.carbona.me/ar/team/member-11/opengraph-image?v=1> |
| <https://www.carbona.me/en/team/member-12> | <https://www.carbona.me/en/team/member-12/opengraph-image?v=1> |
| <https://www.carbona.me/ar/team/member-12> | <https://www.carbona.me/ar/team/member-12/opengraph-image?v=1> |
| <https://www.carbona.me/en/team/member-13> | <https://www.carbona.me/en/team/member-13/opengraph-image?v=1> |
| <https://www.carbona.me/ar/team/member-13> | <https://www.carbona.me/ar/team/member-13/opengraph-image?v=1> |
| <https://www.carbona.me/en/team/member-14> | <https://www.carbona.me/en/team/member-14/opengraph-image?v=1> |
| <https://www.carbona.me/ar/team/member-14> | <https://www.carbona.me/ar/team/member-14/opengraph-image?v=1> |

