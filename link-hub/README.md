# CARBONA Link Hub

A lightweight, independent static page using a traced vector version of the CARBONA mascot, globe artwork, and colors from the source project. It has no build step, backend, framework, or runtime dependency on the CARBONA platform.

## Run locally

Open `index.html` in a browser, or serve this folder with any static file server.

## Edit destinations

All link destinations are centralized in `js/main.js` in the `LINKS` object. The website, email, and phone values are taken from the source project. Social account values are deliberately empty because no official social URLs were present in the workspace. Add a verified URL there before publishing that platform's button; the current page only includes cards for destinations already configured in the HTML.

## Verified links included

- Website: https://www.carbona.me
- Email: Carbona.info@gmail.com
- Phone: +20 11 55328297

No social media URLs were verified in the project.

## Independent deployment

Deploy the contents of this folder as a static site on Vercel, Netlify, GitHub Pages, or any static host. For Vercel, import a separate project and set the Root Directory to `link-hub`; no build command or output directory is required for static HTML. Do not point a production domain here until its owner configures DNS.

All seven social platforms shown on CARBONA's official site (Facebook, Instagram, LinkedIn, X, YouTube, WhatsApp, and TikTok) appear as “Link coming soon” cards because their direct URLs are not published yet. Their configuration entries are in `LINKS.social` in `js/main.js`. Add a verified URL to enable a card as a link.

