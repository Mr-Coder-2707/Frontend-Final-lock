/** Typed API models — shared between the API layer and UI components. */

import type { ThemeSkin } from "@/lib/skins";

export type Role = "COMPANY_ADMIN" | "MANAGER" | "ANALYST" | "VIEWER";
export type UserStatus = "ACTIVE" | "PENDING" | "INACTIVE";

export type Company = {
  id: string;
  name: string;
  industry: string;
  location: string;
  size: string;
  taxRegistration: string | null;
  employeeCount: number;
  facilityNumbers: string[];
  createdAt: string;
};

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  department: string;
  status: UserStatus;
  preferences: UserPreferences;
  companyId: string;
  company: Company;
};

export type UserPreferences = {
  theme?: "light" | "dark" | "system";
  dateFormat?: string;
  language?: "en" | "ar";
  skin?: ThemeSkin;
  /**
   * Profile photo, stored as a small square data URL (downscaled client-side
   * before upload). Lives in the flexible preferences JSON column so avatars
   * need no schema migration.
   */
  avatar?: string;
  notifyProduction?: boolean;
  notifyReport?: boolean;
  notifyInsights?: boolean;
};

export type Employee = {
  id: string;
  name: string;
  email: string;
  role: Role;
  department: string;
  status: UserStatus;
  joinedAt: string;
};

export type InviteCode = {
  id: string;
  code: string;
  used: boolean;
  createdAt: string;
};

// ---------------------------------------------------------------- records
export type MonthlyRecord = {
  month: string;
  fuel: number;
  process: number;
  electricity: number;
  transport: number;
  rawMaterials: number;
  waste: number;
  energy: number;
  output: number;
  total: number;
};

export type ValidationFinding = {
  row: number;
  field: string;
  message: string;
};

export type UploadFile = {
  id: string;
  filename: string;
  fileType: string;
  sizeKb: number;
  status: "processed" | "failed";
  rowsAdded: number;
  findings: ValidationFinding[];
  createdAt: string;
  uploadedBy: string;
};

export type ValidationCheck = {
  labelKey: string;
  ok: boolean;
  detailKey: string;
  params: Record<string, string | number>;
};

export type EmissionFactor = {
  activity: string;
  unit: string;
  factor: string;
  scope: 1 | 2 | 3;
};

// ---------------------------------------------------------------- analytics
export type Kpis = {
  totalCo2: number;
  scope1: number;
  scope2: number;
  scope3: number;
  reductionPct: number;
  reductionAbs: number;
  energy: number;
  energyDeltaPct: number;
  output: number;
  outputDeltaPct: number;
  intensity: number;
};

export type TrendPoint = { label: string; scope1: number; scope2: number; scope3: number };
export type SourceSlice = { key: string; value: number; pct: number };
export type EnergyPoint = { label: string; electricity: number; thermal: number };

export type Insight = {
  kind: "info" | "success" | "warning";
  titleKey: string;
  textKey: string;
  params: Record<string, string | number>;
};

export type Recommendation = {
  titleKey: string;
  textKey: string;
  savingsPerYear: number;
  effort: "high" | "medium" | "low";
  image: string;
};

export type ActivityLogEntry = {
  id: string;
  activity: string;
  details: string;
  status: string;
  createdAt: string;
};

export type DashboardData = {
  kpis: Kpis;
  trend: { granularity: "monthly" | "quarterly"; points: TrendPoint[] };
  sources: SourceSlice[];
  energy: EnergyPoint[];
  insights: Insight[];
  recommendations: Recommendation[];
  activity: ActivityLogEntry[];
  months: { first: string; last: string; count: number };
};

// ---------------------------------------------------------------- production
export type ProductionKpis = {
  energy: number;
  energyDeltaPct: number;
  co2: number;
  co2DeltaPct: number;
  output: number;
  outputDeltaPct: number;
  intensity: number;
  intensityDeltaPct: number;
};

export type LineSummary = {
  id: string;
  name: string;
  energy: number;
  co2: number;
  output: number | null;
  efficiency: number;
  status: "RUNNING" | "WARNING" | "MAINTENANCE";
};

export type ProductionData = {
  kpis: ProductionKpis;
  daily: { date: string; energy: number; co2: number }[];
  lines: LineSummary[];
  alerts: { id: string; titleKey: string; params: Record<string, string | number>; severity: "warning" | "info" }[];
};

// ---------------------------------------------------------------- reports
export type ReportType = "footprint" | "energy" | "sustainability" | "compliance";

export type ReportSummary = {
  id: string;
  title: string;
  type: ReportType;
  periodStart: string;
  periodEnd: string;
  scopes: string;
  createdAt: string;
  createdByName: string;
};

export type ReportContent = {
  kpis: { totalCo2: number; scope1: number; scope2: number; scope3: number; energy: number; output: number; intensity: number };
  monthly: { label: string; scope1: number; scope2: number; scope3: number }[];
  recommendations?: { titleKey: string; textKey: string; savingsPerYear: number; effort: string; image: string }[];
  insights?: { kind: string; titleKey: string; textKey: string; params: Record<string, string | number> }[];
  includeCharts: boolean;
  includeRecommendations: boolean;
  includeInsights: boolean;
};

export type ReportFull = ReportSummary & { content: ReportContent };

// ---------------------------------------------------------------- notifications
export type Notification = {
  id: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
};

// ---------------------------------------------------------------- ai
export type AiMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
};

export type Conversation = {
  id: string;
  title: string;
  updatedAt: string;
  messages: AiMessage[];
};

// ---------------------------------------------------------------- requests
export type LoginRequest = {
  email: string;
  password: string;
  remember: boolean;
  role?: "admin" | "employee";
};
export type RegisterCompanyRequest = {
  locale?: "en" | "ar";
  company: {
    name: string;
    industry: string;
    taxRegistration: string;
    location: string;
    size: string;
    employeeCount: number;
    facilityNumbers: string[];
  };
  admin: { name: string; email: string; password: string };
};
export type RegisterEmployeeRequest = {
  locale?: "en" | "ar";
  code: string;
  name: string;
  email: string;
  password: string;
};
export type RegistrationResult =
  | { user: SessionUser; emailConfirmationRequired: false; email: string }
  | { user: null; emailConfirmationRequired: true; email: string };
export type AddEmployeeRequest = { name: string; email: string; role: Role; department: string };
export type UpdateEmployeeRequest = { name?: string; role?: Role; department?: string };
export type ReportConfigRequest = {
  type: ReportType;
  periodStart: string;
  periodEnd: string;
  scopes: string;
  includeCharts: boolean;
  includeRecommendations: boolean;
  includeInsights: boolean;
};

// ---------------------------------------------------------------- Carbona backend
export type HealthResponse = {
  status: "ok" | "degraded";
  app: unknown;
  retrieval: unknown;
};

export type EmissionsFactor = {
  id: string;
  approved: boolean;
  activity_type: string;
  activity_subcategory?: string | null;
  fuel: string;
  unit: string;
  kgco2e_per_unit: number;
  geography: string;
  geography_region?: string | null;
  source: string;
  source_url?: string | null;
  verification_status?: string;
  is_provisional?: boolean;
  [key: string]: unknown;
};

export type FactorCoverage = {
  by_verification_status: Record<string, number>;
  by_provisional: Record<string, number>;
  known_gaps: string[];
};

export type Membership = {
  user_id: string;
  company_id: string;
  role: "admin" | "employee";
};

export type Assessment = {
  id: string;
  company_id?: string;
  period_start: string;
  period_end: string;
  status: "collecting" | "reviewed" | "results_approved" | "approved";
  created_at?: string;
};

export type ActivityRecord = {
  id: string;
  assessment_id: string;
  quantity: number;
  activity_type: string;
  unit: string;
  fuel: string;
  period: string;
  status: "pending" | "accepted" | "duplicate" | "excluded";
  notes?: string | null;
};

export type CalculationDetail = {
  record_id: string;
  activity_type: string;
  fuel: string;
  unit: string;
  quantity: number;
  kgco2e: number;
  factor_id?: string;
};

export type AssessmentResults = {
  assessment_id: string;
  total_kgco2e: number;
  details: CalculationDetail[];
  exclusions: Array<Record<string, unknown>>;
};

export type AssessmentRecommendations = {
  recommendations: Array<Record<string, unknown>>;
  estimated_savings: number | null;
};

export type CompanyDocument = {
  id: string;
  filename: string;
  kind: "company" | "regulatory";
  created_at: string;
};

export type ChatSource = {
  title?: string;
  source?: string;
  source_url?: string;
  page?: number | null;
  snippet?: string;
  [key: string]: unknown;
};

export type ChatResponse = {
  conversation_id: string;
  answer: string;
  provider: string;
  sources: ChatSource[];
};

export type AgentResponse = {
  answer: string;
  provider: string;
  steps: Array<Record<string, unknown>>;
  sources: ChatSource[];
  assessment?: AssessmentResults;
};
