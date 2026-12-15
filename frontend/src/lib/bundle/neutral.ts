import type { BundleSummary } from "./types";

/**
 * Neutral fallback from `_base.yml`. Used while the account bundle loads
 * and whenever the request fails — never plant-specific "Site" text.
 */
export const NEUTRAL_BUNDLE: BundleSummary = {
  code: "_BASE",
  version: 1,
  name: "Base",
  description: "Neutral terminology fallback",
  icon: "box",
  terminology: {
    en: {
      group: { singular: "Group", plural: "Groups" },
      device: { singular: "Device", plural: "Devices" },
      metric: { singular: "Metric", plural: "Metrics" },
      groupKind: { singular: "Type", plural: "Types" },
      deviceType: { singular: "Device type", plural: "Device types" },
      member: { singular: "Member", plural: "Members" },
      integration: { singular: "Integration", plural: "Integrations" },
      report: { singular: "Report", plural: "Reports" },
      dashboardTitle: "Overview",
      appTagline: "Device and signal monitoring",
      emptyGroups: "No {groups.lower} yet",
      emptyDevices: "No {devices.lower} yet",
    },
  },
  features: {
    measurements: true,
    reports: true,
    integrations: true,
    archive: true,
    bulk: true,
  },
};
