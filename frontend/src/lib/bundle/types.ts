/** Vertical product bundle summary from GET /accounts/bundles[/{code}]. */

export type TermPair = {
  singular: string;
  plural: string;
};

export type LocaleTerminology = {
  group?: TermPair | string;
  device?: TermPair | string;
  metric?: TermPair | string;
  groupKind?: TermPair | string;
  deviceType?: TermPair | string;
  member?: TermPair | string;
  integration?: TermPair | string;
  report?: TermPair | string;
  dashboardTitle?: string;
  appTagline?: string;
  emptyGroups?: string;
  emptyDevices?: string;
  [key: string]: TermPair | string | undefined;
};

export type BundleTerminology = {
  en?: LocaleTerminology;
  [locale: string]: LocaleTerminology | undefined;
};

export type BundleFeatures = Record<string, boolean | undefined>;

export type BundleSummary = {
  code: string;
  version: number;
  name: string;
  description?: string;
  icon?: string;
  terminology: BundleTerminology;
  groupKinds?: Array<{ code: string; label: string; icon?: string; active?: boolean }>;
  metrics?: Array<Record<string, unknown>>;
  deviceTypes?: Array<Record<string, unknown>>;
  features?: BundleFeatures;
  dashboard?: { widgets?: Array<Record<string, unknown>> };
  measurements?: {
    defaultMetrics?: string[];
    defaultRange?: string;
  };
  reports?: Array<Record<string, unknown>>;
  integrations?: { connectors?: string[] };
  signup?: { questions?: Array<Record<string, unknown>> };
  seed?: { sample?: Record<string, unknown> };
};

export type TermKey =
  | "group"
  | "device"
  | "metric"
  | "groupKind"
  | "deviceType"
  | "member"
  | "integration"
  | "report";
