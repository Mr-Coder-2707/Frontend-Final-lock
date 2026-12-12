import Script from "next/script";

/**
 * CARBONA BootSplash — static, server-rendered loading surface.
 *
 * Paints the brand splash within the initial HTML (zero white flash before
 * hydration) and shares its visual language with the React SplashScreen,
 * so the pre-hydration -> hydrated handoff is seamless.
 *
 * The inline script runs pre-paint and:
 *   1. Applies the stored language to <html> (lang/dir + .preload-ar) so
 *      Arabic users get an RTL first paint and a localized footer, even if
 *      React later regenerates this subtree during hydration recovery.
 *   2. Registers `window.__carbonaDismissBoot` (called by AppRoot on mount)
 *      with a fresh DOM lookup each time, plus a window-`load` fallback and
 *      a hard cap — the splash can never trap the user. A CSS-only
 *      auto-dismiss animation covers the no-JS case.
 */

const BOOT_SCRIPT = `(function () {
  try {
    var de = document.documentElement;
    var path = window.location.pathname || "";
    var isArPath = path === "/ar" || path.indexOf("/ar/") === 0;
    var isEnPath = path === "/en" || path.indexOf("/en/") === 0;
    var stored = localStorage.getItem("carbona-i18n");
    var isAr = isArPath ? true : isEnPath ? false : Boolean(stored && stored.indexOf('"ar"') !== -1);
    if (isAr) {
      de.lang = "ar";
      de.dir = "rtl";
      de.classList.add("preload-ar");
    } else {
      de.lang = "en";
      de.dir = "ltr";
      de.classList.remove("preload-ar");
    }
  } catch (e) {}

  /* Apply the persisted theme skin before first paint (no default-skin
     flash). The zustand persist payload is {"state":{"skin":…},…}. */
  try {
    var rawSkin = localStorage.getItem("carbona-skin");
    if (rawSkin) {
      var skinState = JSON.parse(rawSkin);
      var sk = skinState && skinState.state && skinState.state.skin;
      if (sk && sk !== "carbona") {
        document.documentElement.setAttribute("data-skin", String(sk));
      }
    }
  } catch (e) {}

  if (window.__carbonaDismissBoot) return;
  var dismissed = false;
  function dismiss() {
    if (dismissed) return;
    dismissed = true;
    /* Exit state lives on <html>, which React does not own — mutating the
       splash node itself would trip React's hydration diff. */
    var root = document.documentElement;
    root.classList.add("boot-exit");
    window.setTimeout(function () {
      root.classList.add("boot-gone");
    }, 480);
  }
  window.__carbonaDismissBoot = dismiss;
  var MIN_SHOW_MS = 700;
  function onLoad() {
    window.setTimeout(dismiss, Math.max(0, MIN_SHOW_MS - performance.now()));
  }
  if (document.readyState === "complete") onLoad();
  else window.addEventListener("load", onLoad, { once: true });
  window.setTimeout(dismiss, 4000);
})();`;

export function BootSplash() {
  return (
    <div id="boot-splash" className="boot-splash splash-surface" aria-hidden="true">
      <div className="splash-inner">
        <img
          src="/mascot.png"
          alt=""
          width={624}
          height={420}
          className="splash-mascot animate-[splash-float_3.4s_ease-in-out_0.7s_infinite]"
          fetchPriority="high"
        />
        <div className="splash-wordmark">
          <span className="splash-ar" dir="rtl" lang="ar">
            كربونة
          </span>
          <span className="splash-en">CARBONA</span>
        </div>
        <div className="splash-bar">
          <div className="splash-fill splash-fill--indeterminate" />
        </div>
      </div>
      <p className="splash-footer">
        <span className="splash-line splash-line--en">
          Carbon footprint management and environmental intelligence for Egyptian industry.
        </span>
        <span className="splash-line splash-line--ar" dir="rtl" lang="ar">
          إدارة البصمة الكربونية والذكاء البيئي للصناعة المصرية.
        </span>
      </p>
      <Script
        id="carbona-boot-script"
        strategy="beforeInteractive"
        dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }}
      />
    </div>
  );
}
