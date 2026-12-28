import type {
  SearchConstraints,
  SearchIntentResult,
  SearchSource,
} from "./search-types.ts";

const ARABIC_CHAR_RE = /[\u0600-\u06FF]/;
const ARABIC_DIACRITICS_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(ARABIC_DIACRITICS_RE, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return url;
  }
}

export function extractConstraints(rawMessage: string): SearchConstraints {
  const n = normalizeText(rawMessage);
  const constraints: SearchConstraints = {};

  if (/(في مصر فقط|في مصر بس|مصر فقط|مصر بس|داخل مصر|egypt only|only in egypt|in egypt)/i.test(n)) {
    constraints.region = "Egypt";
  }

  if (/(اخر سنه|السنه الاخيره|اخر 12 شهر|الحديثه|الاحدث|last year|past year|recent year|latest)/i.test(n)) {
    constraints.timeframe = "last year";
  }

  if (/(مصادر رسميه|جهات رسميه|حكوميه|رسمي|official sources|government sources|official)/i.test(n)) {
    constraints.sourceType = "official";
  } else if (/(مصادر اكاديميه|ابحاث|دراسات|علميه|academic sources|research papers|scholarly|peer[- ]reviewed)/i.test(n)) {
    constraints.sourceType = "academic";
  }

  if (/(استبعد المصادر القديمه|بدون القديم|شيل القديم|exclude old|no old sources|filter out old)/i.test(n)) {
    constraints.excludeOld = true;
  }

  if (/(قارن النتايج|قارن بينهم|مقارنه|compare results|compare them|comparison)/i.test(n)) {
    constraints.compare = true;
  }

  return constraints;
}

function hasAnyConstraint(c: SearchConstraints): boolean {
  return Boolean(c.region || c.timeframe || c.sourceType || c.excludeOld || c.compare);
}

/**
 * Strips leading Arabic/English search command prefixes so the core topic query is clean.
 */
function stripSearchPrefix(rawMessage: string): string {
  return rawMessage
    .trim()
    .replace(/^(?:يا\s+كربون[ةه][،,\s]+)?(?:لو\s+سمحت\s+|من\s+فضلك\s+|ممكن\s+)?/i, "")
    .replace(
      /^(?:ابحث(?:لي|لى)?\s+عن|دور(?:لي|لى)?\s+عل[يى]|هات\s+(?:أحدث|احدث)\s+المعلومات\s+عن|اعمل\s+بحث\s+عن|search\s+for|find\s+information\s+about|find\s+out\s+about|look\s+up|search\s+about|search)\s+/i,
      "",
    )
    .trim();
}

/**
 * Context-aware search intent detector for Arabic and English chat and voice messages.
 */
export function detectSearchIntent(
  rawMessage: string,
  activeSearch?: { query: string; constraints: SearchConstraints } | null,
): SearchIntentResult {
  const message = rawMessage.trim();
  const isArabic = ARABIC_CHAR_RE.test(message);
  const n = normalizeText(message);

  if (!n) {
    return { kind: "none", query: "", constraints: {}, isArabic };
  }

  const parsedConstraints = extractConstraints(message);

  // 1. Expand sources / go deeper
  const isExpand =
    /(هات مصادر اكتر|مصادر اكتر|دور بشكل اعمق|ابحث بشكل اعمق|كمل البحث|find more sources|more sources|go deeper|deeper search|continue searching|find more information)/i.test(
      n,
    );
  if (isExpand && activeSearch) {
    return {
      kind: "expand_sources",
      query: activeSearch.query,
      constraints: { ...activeSearch.constraints, ...parsedConstraints },
      isArabic,
    };
  }

  // 2. Explicit re-search (Search Again)
  const isReSearch =
    /(ابحث تاني|ابحث مره تانيه|دور تاني|دور مره تانيه|عيد البحث|search again|run the search again|refresh search|re-?search)/i.test(
      n,
    );
  if (isReSearch && activeSearch) {
    return {
      kind: "re_search",
      query: activeSearch.query,
      constraints: { ...activeSearch.constraints, ...parsedConstraints },
      isArabic,
    };
  }

  // 3. Explicit new search command
  const isNewSearch =
    /^(?:يا كربونه[،,\s]+)?(?:لو سمحت |من فضلك |ممكن )?(?:ابحث(?:لي)? عن|دور(?:لي)? علي|هات احدث المعلومات عن|اعمل بحث عن|search for|find information about|find out about|look up|search about)/i.test(
      n,
    );

  if (isNewSearch) {
    const cleaned = stripSearchPrefix(message);
    // Treat "ابحث عن الموضوع ده في مصر فقط" as a refinement when an active search exists
    if (activeSearch && /(الموضوع ده|هذا الموضوع|نفس الموضوع|this topic|that topic|same topic)/i.test(n)) {
      return {
        kind: "refine",
        query: activeSearch.query,
        constraints: { ...activeSearch.constraints, ...parsedConstraints },
        isArabic,
      };
    }
    return {
      kind: "new_search",
      query: cleaned || message,
      constraints: parsedConstraints,
      isArabic,
    };
  }

  // 4. Refinement of active search using constraints (preserves unnamed constraints)
  if (activeSearch && hasAnyConstraint(parsedConstraints)) {
    return {
      kind: "refine",
      query: activeSearch.query,
      constraints: { ...activeSearch.constraints, ...parsedConstraints },
      isArabic,
    };
  }

  // 5. Follow-up question referencing the current search results
  if (
    activeSearch &&
    /(النقطه التانيه|النقطه الاولي|النقطه التالته|النتيجه|المصدر|المصادر|detai?ls? about|point \d|second point|first point|those results|these sources)/i.test(
      n,
    )
  ) {
    return {
      kind: "follow_up",
      query: activeSearch.query,
      constraints: activeSearch.constraints,
      isArabic,
    };
  }

  return { kind: "none", query: "", constraints: {}, isArabic };
}

export function buildEffectiveSearchQuery(baseQuery: string, constraints: SearchConstraints): string {
  const parts = [baseQuery.trim()];
  if (constraints.region) parts.push(`in ${constraints.region}`);
  if (constraints.timeframe) parts.push(constraints.timeframe);
  if (constraints.sourceType === "official") parts.push("official government international report");
  if (constraints.sourceType === "academic") parts.push("academic peer-reviewed research study");
  if (constraints.excludeOld) parts.push("recent up-to-date");
  return parts.filter(Boolean).join(" ");
}

export function computeSourceDiff(
  previousSources: SearchSource[] | undefined,
  nextSources: SearchSource[],
): { sources: SearchSource[]; newSourceCount: number } {
  if (!previousSources?.length) {
    return {
      sources: nextSources.map((s) => ({ ...s, isNew: false })),
      newSourceCount: nextSources.length,
    };
  }
  const prevUrls = new Set(previousSources.map((s) => s.url.trim().toLowerCase()));
  let newSourceCount = 0;
  const sources = nextSources.map((source) => {
    const isNew = !prevUrls.has(source.url.trim().toLowerCase());
    if (isNew) newSourceCount += 1;
    return { ...source, isNew };
  });
  return { sources, newSourceCount };
}
