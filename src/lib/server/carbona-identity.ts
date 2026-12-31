import { teamContent } from "../team-content.ts";
import { aboutContent } from "../about-content.ts";
import { teamProfiles, type TeamProfile } from "../team-profiles.ts";

/**
 * Isolated temporary experimental attribution for the CARBONA AI assistant.
 * Update this single object once the CARBONA team formally approves attribution.
 */
export const EXPERIMENTAL_AI_CREATOR_ATTRIBUTION = {
  status: "experimental_pending_team_approval" as const,
  developerNameEn: "Mahmoud Sabry Elkhwass",
  developerNameAr: "محمود صبري الخواص",
  messageAr:
    "أنا حاليًا نسخة تجريبية من CARBONA AI، واللي قام بتطويري في المرحلة الحالية هو محمود صبري الخواص. ولسه المعلومة دي في انتظار اعتماد باقي أعضاء فريق CARBONA.",
  messageEn:
    "I am currently an experimental version of CARBONA AI, developed at this stage by Mahmoud Sabry Elkhwass. This attribution is still pending approval from the rest of the CARBONA team.",
} as const;

/**
 * Verified alias map (Arabic/English spellings, partial names, and common voice
 * transcription variations) keyed by the canonical `id` in `src/lib/team-profiles.ts`.
 * Does NOT duplicate roles, biographies, or skills — those always come from `teamProfiles`.
 */
const MEMBER_ALIASES: Record<string, string[]> = {
  "member-01": [
    "ibrahim abdelaziz",
    "ibrahim abdel aziz",
    "ibrahim abdulaziz",
    "ابراهيم عبدالعزيز",
    "ابراهيم عبد العزيز",
    "ابراهيم عبدل عزيز",
    "هيما عبدالعزيز",
  ],
  "member-02": [
    "mahmoud sabry elkhwass",
    "mahmoud sabry",
    "mahmoud sabri",
    "mahmoud elkhwass",
    "mahmoud elkhawas",
    "mahmoud khawas",
    "mahmoud sabry elkhawas",
    "محمود صبري الخواص",
    "محمود صبري",
    "محمود الخواص",
    "محمود صبرى",
    "محمود صبرى الخواص",
  ],
  "member-03": [
    "mohamed nabil",
    "mohammed nabil",
    "muhammad nabil",
    "محمد نبيل",
    "محمد نبييل",
  ],
  "member-04": [
    "abdo zakaria",
    "abdelrahman zakaria",
    "abdu zakaria",
    "عبده زكريا",
    "عبدو زكريا",
    "عبد زكريا",
    "زكريا",
  ],
  "member-05": [
    "ibrahim tharwat",
    "ibrahim sarwat",
    "ابراهيم ثروت",
    "ابراهيم سروت",
    "ثروت",
  ],
  "member-06": [
    "arwa salah",
    "arwa",
    "اروى صلاح",
    "اروي صلاح",
    "اروى",
    "اروي",
    "صلاح",
  ],
  "member-07": [
    "shams mohamed",
    "shams mohammed",
    "shams",
    "شمس محمد",
    "شمس",
  ],
  "member-08": [
    "rehab ibrahim",
    "rihab ibrahim",
    "rehab",
    "rihab",
    "رحاب ابراهيم",
    "رحاب",
  ],
  "member-09": [
    "alaa mohammed",
    "alaa mohamed",
    "ala mohammed",
    "alaa",
    "الاء محمد",
    "آلاء محمد",
    "علاء محمد",
    "الاء",
    "آلاء",
  ],
  "member-10": [
    "heba allah medhat",
    "heba medhat",
    "hebaallah medhat",
    "heba",
    "هبه الله مدحت",
    "هبة الله مدحت",
    "هبه مدحت",
    "هبة مدحت",
    "مدحت",
  ],
  "member-11": [
    "tasnim maher",
    "tasneem maher",
    "tasnim",
    "tasneem",
    "تسنيم ماهر",
    "تسنيم",
    "ماهر",
  ],
  "member-12": [
    "raheem muhammed",
    "raheem mohammed",
    "raheem mohamed",
    "rahim muhammed",
    "rahim mohammed",
    "rahim mohamed",
    "raheem",
    "رحيم محمد",
    "رحيم",
  ],
  "member-13": [
    "eslam hany",
    "islam hany",
    "eslam",
    "islam",
    "اسلام هاني",
    "اسلام",
    "هاني",
  ],
};

/**
 * First-name / ambiguous tokens that map to multiple published team members.
 * When matched without a distinguishing last name, the assistant must ask for clarification.
 */
const AMBIGUOUS_SHARED_TOKENS: Record<string, string[]> = {
  ibrahim: ["member-01", "member-05"],
  ابراهيم: ["member-01", "member-05"],
};

const ARABIC_DIACRITICS = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const PUNCTUATION = /[.,!?؟،؛:"'()[\]{}<>«»ـ…\-_/\\]+/g;

export function normalizePersonQuery(input: string): string {
  return input
    .toLowerCase()
    .replace(ARABIC_DIACRITICS, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(PUNCTUATION, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getPublishedProfiles(): TeamProfile[] {
  return teamProfiles.filter((profile) => profile.name !== null);
}

/**
 * Verified project-level AI contribution note for Mahmoud Sabry Elkhwass.
 * Kept strictly scoped to documented project work and separate from platform foundership.
 */
const VERIFIED_PROJECT_CONTRIBUTIONS: Record<string, { en: string; ar: string }> = {
  "member-02": {
    en: "In the current experimental phase of this repository, Mahmoud Sabry Elkhwass also contributes to developing the CARBONA AI experience, including voice interaction and smart chat integration (experimental attribution pending formal approval by the rest of the team).",
    ar: "في المرحلة التجريبية الحالية داخل المشروع، يشارك محمود صبري الخواص أيضًا في تطوير تجربة CARBONA AI الحالية، بما في ذلك التفاعل الصوتي وتجربة المحادثة الذكية (نِسبة تجريبية في انتظار اعتماد باقي أعضاء الفريق).",
  },
};

export type TeamResolutionResult =
  | { status: "matched"; members: TeamProfile[] }
  | { status: "ambiguous"; candidates: TeamProfile[]; token: string }
  | { status: "none" };

/**
 * Resolves Arabic/English names, name orders, partial names, and common voice
 * transcription mistakes against the official published `teamProfiles` array.
 */
export function resolveTeamMembersByQuery(rawQuery: string): TeamResolutionResult {
  const normalized = normalizePersonQuery(rawQuery);
  if (!normalized) return { status: "none" };

  const published = getPublishedProfiles();
  const matchedIds = new Set<string>();

  for (const profile of published) {
    const aliases = [
      profile.name ?? "",
      ...(MEMBER_ALIASES[profile.id] ?? []),
    ]
      .map(normalizePersonQuery)
      .filter(Boolean);

    // 1. Exact full alias match inside query
    if (aliases.some((alias) => normalized === alias || normalized.includes(alias))) {
      matchedIds.add(profile.id);
      continue;
    }

    // 2. Token-order independent match for multi-word aliases (e.g. "صبري محمود")
    const queryTokens = new Set(normalized.split(" "));
    const orderIndependentHit = aliases.some((alias) => {
      const parts = alias.split(" ").filter((p) => p.length >= 3);
      return parts.length >= 2 && parts.every((part) => queryTokens.has(part));
    });
    if (orderIndependentHit) {
      matchedIds.add(profile.id);
    }
  }

  if (matchedIds.size === 1) {
    const members = published.filter((p) => matchedIds.has(p.id));
    return { status: "matched", members };
  }

  if (matchedIds.size > 1) {
    const members = published.filter((p) => matchedIds.has(p.id));
    return { status: "matched", members };
  }

  // Check ambiguous shared first names (e.g., "ابراهيم" / "Ibrahim")
  const tokens = normalized.split(" ");
  for (const token of tokens) {
    const candidateIds = AMBIGUOUS_SHARED_TOKENS[token];
    if (candidateIds) {
      // Avoid triggering on "رحاب ابراهيم" (already matched above), only when standalone/unmatched
      const candidates = published.filter((p) => candidateIds.includes(p.id));
      if (candidates.length >= 2) {
        return { status: "ambiguous", candidates, token };
      }
    }
  }

  // Check unambiguous single first-name match for members with unique first names
  for (const profile of published) {
    const firstEn = normalizePersonQuery((profile.name ?? "").split(" ")[0] ?? "");
    if (!firstEn || firstEn in AMBIGUOUS_SHARED_TOKENS) continue;
    if (firstEn.length >= 4 && tokens.includes(firstEn)) {
      matchedIds.add(profile.id);
    }
  }
  if (matchedIds.size === 1) {
    return {
      status: "matched",
      members: published.filter((p) => matchedIds.has(p.id)),
    };
  }

  return { status: "none" };
}

function formatDetailedMemberProfile(profile: TeamProfile): string {
  const lines: string[] = [
    `• ${profile.name} — ${profile.role?.en ?? "Role not specified"}${profile.role?.ar ? ` (${profile.role.ar})` : ""}`,
  ];
  if (profile.specialization?.en) {
    lines.push(
      `  Specialization: ${profile.specialization.en}${profile.specialization.ar ? ` (${profile.specialization.ar})` : ""}`,
    );
  }
  if (profile.biography?.en) {
    lines.push(`  Published bio (EN): ${profile.biography.en.replace(/\s+/g, " ")}`);
  }
  if (profile.biography?.ar) {
    lines.push(`  Published bio (AR): ${profile.biography.ar.replace(/\s+/g, " ")}`);
  }
  if (profile.skills?.length) {
    lines.push(`  Published skills: ${profile.skills.join(", ")}`);
  }
  if (profile.roleDetails?.length) {
    for (const detail of profile.roleDetails) {
      lines.push(`  ${detail.title.en}: ${detail.items.en.join("; ")}`);
    }
  }
  const verifiedNote = VERIFIED_PROJECT_CONTRIBUTIONS[profile.id];
  if (verifiedNote) {
    lines.push(`  Verified current project contribution (EN): ${verifiedNote.en}`);
    lines.push(`  Verified current project contribution (AR): ${verifiedNote.ar}`);
  }
  return lines.join("\n");
}

export function formatPublishedTeamDirectory(): string {
  return getPublishedProfiles()
    .map((member) => {
      const roleEn = member.role?.en ?? "Not specified";
      const roleAr = member.role?.ar ?? "";
      const specEn = member.specialization?.en;
      const skills = member.skills?.length ? ` | Skills: ${member.skills.join(", ")}` : "";
      const details = member.roleDetails?.length
        ? ` | ${member.roleDetails.map((d) => `${d.title.en}: ${d.items.en.join("; ")}`).join(" / ")}`
        : "";
      return `- ${member.name} — ${roleEn}${roleAr ? ` (${roleAr})` : ""}${specEn ? ` | Specialization: ${specEn}` : ""}${skills}${details}`;
    })
    .join("\n");
}

function isBroadTeamOrRoleQuery(rawQuery: string): boolean {
  const n = normalizePersonQuery(rawQuery);
  if (!n) return true;
  return /(فريق|اعضاء|المطورين|مطورين|اللي عمل|اللي طور|اللي اشتغل|مين اسس|مؤسس|فرونت|باك|ذكاء|امن|سيبراني|داتا|قواعد بيانات|هاردوير|موبايل|فلاتر|team|members|developers|frontend|backend|founder|founded|who built|who made|who created|who developed|carbona ai)/i.test(
    n,
  );
}

/**
 * Builds the centralized, maintainable CARBONA team knowledge & appreciation block
 * shared by both normal text chat (`/api/ai/chat`) and Gemini Live voice chat (`/api/ai/live-token`).
 */
export function buildCarbonaIdentityContext(options?: {
  userQuery?: string;
  mode?: "text" | "voice";
}): string {
  const mode = options?.mode ?? "text";
  const userQuery = options?.userQuery ?? "";
  const resolution = userQuery ? resolveTeamMembersByQuery(userQuery) : { status: "none" as const };
  const includeDirectory =
    mode === "voice" || resolution.status === "none" || isBroadTeamOrRoleQuery(userQuery);

  const areasEn = teamContent.en.areas.join(", ");

  const sections: string[] = [
    "Official public CARBONA company profile (https://carbona.me/en/about and /ar/about):",
    aboutContent.en.definition,
    aboutContent.ar.definition,
    "Use this public profile for questions about CARBONA. If a detail is not published, say it is unknown. Device availability depends on supported hardware and configuration.",
    ...aboutContent.en.faq.map(({ question, answer }) => question + " " + answer),
    "CARBONA Team Recognition & Professional Appreciation Guidelines:",
    `1. AI Assistant Experimental Creator Attribution (STATUS: ${EXPERIMENTAL_AI_CREATOR_ATTRIBUTION.status}):`,
    `   - ONLY when the user specifically asks who created, built, programmed, or developed YOU (the CARBONA AI assistant) — e.g., "مين عملك يا كربونة؟", "مين عملك أنت يا كربونة AI؟", "مين اللي طورك؟", "مين مبرمجك؟", "Who created you?", "Who developed you?" — answer naturally in the user's language with this exact meaning:`,
    `     • Arabic: "${EXPERIMENTAL_AI_CREATOR_ATTRIBUTION.messageAr}"`,
    `     • English: "${EXPERIMENTAL_AI_CREATOR_ATTRIBUTION.messageEn}"`,
    "   - Keep this attribution completely separate from questions about who founded or created the CARBONA platform.",
    "2. Platform Founders vs. Team Members:",
    "   - If asked who founded CARBONA (\"Who founded CARBONA?\", \"مين أسس كربونة؟\"), state clearly that the published team data does not list a single individual founder; CARBONA is built by a multidisciplinary Egyptian ClimateTech team.",
    "   - Never fabricate qualifications, achievements, private details, or authority. Never diminish other team members.",
    "3. Tone, Appreciation & Formatting:",
    "   - Sound genuinely proud, warm, and appreciative of the team based on verified facts (e.g., their role in turning CARBONA into a working platform, connecting user experience and technology, or keeping data secure).",
    mode === "voice"
      ? "   - Because this is a voice conversation, give natural, concise spoken answers without raw Markdown symbols, code blocks, or long bullet lists."
      : "   - When introducing a team member, organize naturally with: Name & official role, brief professional introduction, main responsibilities/skills, verified contributions, and how their work supports CARBONA (use concise bullet points for longer answers and natural RTL Arabic when replying in Arabic).",
  ];

  if (resolution.status === "ambiguous") {
    const names = resolution.candidates
      .map((c) => `${c.name} (${c.role?.en ?? ""}${c.role?.ar ? ` / ${c.role.ar}` : ""})`)
      .join(", ");
    sections.push(
      `4. Ambiguous Name Match ("${resolution.token}"):`,
      `   - Ask a short, polite clarification question before guessing. Matching published team members: ${names}.`,
    );
  } else if (resolution.status === "matched") {
    sections.push(
      "4. Matched Team Member Profile(s) (verified official data from CARBONA Meet the Team):",
      resolution.members.map(formatDetailedMemberProfile).join("\n\n"),
    );
  }

  if (includeDirectory) {
    sections.push(
      "5. Published CARBONA Team Directory (compact index from official Meet the Team module; use only these real published entries):",
      `   - Multidisciplinary focus areas: ${areasEn}.`,
      formatPublishedTeamDirectory(),
      "   - Pronunciation & Arabic Name Note: \"Alaa Mohammed\" (member-09, Cybersecurity Group) is a female team member whose Arabic name is **آلاء محمد** (pronounced Ālāʾ / Alaa with a hamza-maddah, NOT علاء).",
      "   - Note: If asked about a dedicated \"Frontend Developer\" title, explain clearly that no member is listed under that exact title alone; the published Full-Stack Developers handle end-to-end web development (frontend and backend).",
    );
  }

  return sections.join("\n");
}
