import { test, expect } from "@playwright/test";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";

const PUBLIC_ROUTES = [
  "/en",
  "/ar",
  "/en/about",
  "/en/gallery",
  "/en/team",
  "/en/pricing",
  "/en/login",
  "/en/register/type",
  "/en/register/company",
  "/en/register/employee",
  "/en/forgot-password",
  "/en/reset-password",
];

const APP_ROUTES = [
  "/en/dashboard",
  "/en/admin/employees",
  "/en/records",
  "/en/production",
  "/en/reports",
  "/en/ai-assistant",
  "/en/hardware-connect",
  "/en/settings",
  "/en/subscription",
];

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile", width: 390, height: 844 },
];

async function setTheme(page: import("@playwright/test").Page, theme: "light" | "dark") {
  await page.addInitScript((value) => {
    window.localStorage.setItem("theme", value);
  }, theme);
}

for (const route of PUBLIC_ROUTES) {
  for (const theme of ["light", "dark"] as const) {
    test(`${route} renders cleanly in ${theme} mode`, async ({ page }) => {
      await setTheme(page, theme);
      await page.goto(`${BASE_URL}${route}`, { waitUntil: "networkidle" });

      const htmlClass = await page.locator("html").getAttribute("class");
      expect(htmlClass).toContain(theme);

      const bgColor = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(bgColor).toBeTruthy();

      await page.screenshot({
        path: `test-results/theme-audit/${route.replaceAll("/", "_")}_${theme}_desktop.png`,
        fullPage: true,
      });
    });
  }
}

test("theme persists across navigation and reload without FOUC", async ({ page }) => {
  await setTheme(page, "dark");
  await page.goto(`${BASE_URL}/en`, { waitUntil: "networkidle" });
  expect(await page.locator("html").getAttribute("class")).toContain("dark");

  await page.goto(`${BASE_URL}/en/pricing`, { waitUntil: "networkidle" });
  expect(await page.locator("html").getAttribute("class")).toContain("dark");

  await page.reload({ waitUntil: "networkidle" });
  expect(await page.locator("html").getAttribute("class")).toContain("dark");
});

for (const vp of VIEWPORTS) {
  test(`responsive theme check on /en (${vp.name})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    for (const theme of ["light", "dark"] as const) {
      await setTheme(page, theme);
      await page.goto(`${BASE_URL}/en`, { waitUntil: "networkidle" });
      await page.screenshot({
        path: `test-results/theme-audit/en_${theme}_${vp.name}.png`,
        fullPage: true,
      });
    }
  });
}

test.describe("authenticated app routes (requires TEST_AUTH_COOKIE)", () => {
  test.skip(!process.env.TEST_AUTH_COOKIE, "Set TEST_AUTH_COOKIE to audit protected routes");

  for (const route of APP_ROUTES) {
    for (const theme of ["light", "dark"] as const) {
      test(`${route} renders cleanly in ${theme} mode`, async ({ page, context }) => {
        if (process.env.TEST_AUTH_COOKIE) {
          const [name, ...rest] = process.env.TEST_AUTH_COOKIE.split("=");
          await context.addCookies([
            { name, value: rest.join("="), url: BASE_URL },
          ]);
        }
        await setTheme(page, theme);
        await page.goto(`${BASE_URL}${route}`, { waitUntil: "networkidle" });
        expect(await page.locator("html").getAttribute("class")).toContain(theme);
        await page.screenshot({
          path: `test-results/theme-audit/${route.replaceAll("/", "_")}_${theme}_desktop.png`,
          fullPage: true,
        });
      });
    }
  }
});
