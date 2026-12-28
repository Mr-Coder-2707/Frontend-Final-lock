export type SearchIntentKind =
  | "none"
  | "new_search"
  | "re_search"
  | "refine"
  | "expand_sources"
  | "follow_up";

export type SearchSourceType = "general" | "official" | "academic";

export interface SearchConstraints {
  region?: string;
  timeframe?: string;
  sourceType?: SearchSourceType;
  excludeOld?: boolean;
  compare?: boolean;
}

export interface SearchIntentResult {
  kind: SearchIntentKind;
  query: string;
  constraints: SearchConstraints;
  isArabic: boolean;
}

export interface SearchSource {
  id: string;
  index: number;
  title: string;
  url: string;
  domain: string;
  isNew?: boolean;
}

export interface SearchResultSnapshot {
  id: string;
  query: string;
  effectiveQuery: string;
  constraints: SearchConstraints;
  summaryMarkdown: string;
  sources: SearchSource[];
  executedAt: string;
  mode: "new_search" | "re_search" | "refine" | "expand_sources";
  previousSnapshotId?: string;
  newSourceCount: number;
  isArabic: boolean;
  searchQueriesUsed?: string[];
}
