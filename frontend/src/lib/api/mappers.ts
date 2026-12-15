import type { Device, DeviceType, Member, RoleCode, Site } from "@/lib/mock";
import type { DeviceDto, MemberDto, GroupDto } from "./types";

export function mapGroup(s: GroupDto, kindLabel?: string): Site {
  return {
    id: String(s.id),
    code: s.code,
    name: s.name,
    timezone: s.timezone ?? "UTC",
    status: (s.status as Site["status"]) ?? "ACTIVE",
    kind: kindLabel ?? s.kind ?? "",
    address: s.address ?? undefined,
    description: s.description ?? undefined,
  };
}

/** @deprecated Use mapGroup */
export const mapSite = mapGroup;

export function mapDeviceType(deviceType: string): DeviceType {
  if (deviceType === "GATEWAY") return "GATEWAY";
  if (deviceType === "SERVER") return "SERVER";
  if (deviceType === "HARNESS") return "HARNESS";
  return "ANALYSER";
}

export function mapDevice(d: DeviceDto): Device {
  return {
    id: String(d.id),
    name: d.deviceCode,
    model: d.model ?? d.deviceType,
    type: mapDeviceType(d.deviceType),
    siteCode: d.groupCode,
    parentId: d.parentDeviceId != null ? String(d.parentDeviceId) : undefined,
    profile: d.deviceType,
    status: (d.status as Device["status"]) ?? "ACTIVE",
    lastSeenMin: 0,
  };
}

export function mapMember(m: MemberDto): Member {
  return {
    id: String(m.userId),
    name: [m.firstName, m.lastName].filter(Boolean).join(" ") || m.emailAddress,
    email: m.emailAddress,
    role: (m.roleCode as RoleCode) || "USER",
    siteCodes: "ALL",
    status: (m.status as Member["status"]) || "ACTIVE",
  };
}
