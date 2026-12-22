import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { isSupportedLocale } from "@/lib/i18n/locales";
import { profileCopy, findTeamProfile } from "@/lib/team-profiles";
import { profilePresentation } from "@/lib/team-profile-seo";

export const runtime = "nodejs";
export const dynamic = "force-static";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

async function arabicText(text: string, fontSize: number, color: string, width: number) {
  if (!/[\u0600-\u06ff]/.test(text)) return null;
  const escaped = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  // Pango shapes Arabic and resolves bidirectional text before ImageResponse lays it out.
  const { data, info } = await sharp({
    text: {
      text: `<span foreground="${color}">${escaped}</span>`,
      font: `Cairo ${fontSize}`,
      fontfile: join(process.cwd(), "src/assets/fonts/Cairo-variable.ttf"),
      width, align: "right", rgba: true,
    },
  }).png().toBuffer({ resolveWithObject: true });
  return { src: `data:image/png;base64,${data.toString("base64")}`, width: info.width, height: info.height };
}

export default async function Image({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  const profile = findTeamProfile(slug);
  if (!isSupportedLocale(locale) || !profile) return new Response(null, { status: 404 });
  const { index, name, role } = profilePresentation(locale, profile);
  const latinFont = await readFile(join(process.cwd(), "src/assets/fonts/Cairo-latin.woff"));
  let portrait: string | undefined;
  if (profile.photo) {
    // Profile photos are stored under public/ and supplied with verified records.
    const file = await readFile(join(process.cwd(), "public", profile.photo.src.replace(/^\//, "")));
    const png = await sharp(file).rotate().resize(410, 410, { fit: "cover" }).png().toBuffer();
    portrait = `data:image/png;base64,${png.toString("base64")}`;
  }
  const c = profileCopy[locale];
  const number = String(index + 1).padStart(2, "0");
  const roleText = role || c.placeholder;
  const footerText = `${locale === "ar" ? "فريق كربونة" : "CARBONA TEAM"}${profile.brand ? ` · ${profile.brand}` : ""}`;
  const [nameArt, roleArt, footerArt, pendingArt] = await Promise.all([
    arabicText(name, name.length > 24 ? 45 : 58, "#F5F3EC", 560),
    arabicText(roleText, 27, "#D8BD86", 560),
    arabicText(footerText, 20, "#D8BD86", 260),
    arabicText(c.portraitPending, 22, "#D8BD86", 260),
  ]);
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", backgroundColor: "#0B2923", color: "#F5F3EC", padding: 34, fontFamily: "CairoLatin" }}>
      <div style={{ display: "flex", width: "100%", height: "100%", border: "2px solid #B99A62", padding: 42, alignItems: "center", gap: 36 }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, height: "100%", justifyContent: "space-between", alignItems: locale === "ar" ? "flex-end" : "flex-start" }}>
          <div style={{ display: "flex", color: "#B99A62", fontSize: 30, letterSpacing: 4 }}>CARBONA</div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: locale === "ar" ? "flex-end" : "flex-start", textAlign: locale === "ar" ? "right" : "left" }}>
            {nameArt ? <img {...nameArt} alt="" /> : <div style={{ display: "flex", fontSize: name.length > 24 ? 45 : 58, lineHeight: 1.35 }}>{name}</div>}
            {roleArt ? <img {...roleArt} alt="" /> : <div style={{ display: "flex", color: "#D8BD86", fontSize: 27 }}>{roleText}</div>}
          </div>
          {footerArt ? <img {...footerArt} alt="" /> : <div style={{ display: "flex", color: "#D8BD86", fontSize: 20 }}>{footerText}</div>}
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
          <div style={{ display: "flex", width: 410, height: 410, borderRadius: "50%", border: "5px solid #B99A62", backgroundColor: "#123C32", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
            {portrait ? <img src={portrait} width={400} height={400} alt="" /> : (
              <div style={{ display: "flex", width: 280, height: 280, border: "2px solid #B99A62", alignItems: "center", justifyContent: "center", transform: "rotate(45deg)" }}>
                <div style={{ display: "flex", color: "#D8BD86", fontSize: 82, transform: "rotate(-45deg)" }}>{number}</div>
              </div>
            )}
          </div>
          {!portrait && (pendingArt ? <img {...pendingArt} alt="" /> : <div style={{ display: "flex", color: "#D8BD86", fontSize: 22 }}>{c.portraitPending}</div>)}
        </div>
      </div>
    </div>,
    { ...size, fonts: [
      { name: "CairoLatin", data: latinFont, weight: 400, style: "normal" },
    ] },
  );
}
