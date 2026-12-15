import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { allowedActions } from "@/components/bulk/bulk";
import {
  buildDeviceModifyPayload,
  deviceBulkActions,
} from "@/components/devices/deviceBulkActions";
import { DeviceFormDialog } from "@/components/devices/DeviceFormDialog";
import {
  buildCreatePayload,
  buildUpdatePayload,
  emptyDeviceForm,
  validateDeviceForm,
} from "@/components/devices/deviceForm";
import { plantpulse } from "@/lib/api/plantpulseClient";
import type { DeviceDto } from "@/lib/api/types";

vi.mock("@/lib/api/plantpulseClient", () => ({
  plantpulse: {
    createDevice: vi.fn(),
    updateDevice: vi.fn(),
  },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

describe("device modify payload", () => {
  it("sends only ticked fields", () => {
    expect(
      buildDeviceModifyPayload({
        applyModel: true,
        model: "  UV500 ",
        applySerial: false,
        serial: "SN",
        applyParent: true,
        parentDeviceId: "42",
      }),
    ).toEqual({ payload: { model: "UV500", parentDeviceId: 42 } });
  });

  it("clears parent and rejects empty change", () => {
    expect(
      buildDeviceModifyPayload({ applyParent: true, parentDeviceId: "" }),
    ).toEqual({ payload: { parentDeviceId: null } });
    expect(buildDeviceModifyPayload({ applyModel: false })).toEqual({
      error: "Select at least one field to change",
    });
    expect(
      buildDeviceModifyPayload({
        applyParent: true,
        parentDeviceId: "gw-1",
      }),
    ).toHaveProperty("error");
  });
});

describe("device bulk privileges", () => {
  it("offers ARCHIVE and MODIFY under device.provision", () => {
    const actions = deviceBulkActions();
    expect(actions.map((a) => a.action)).toEqual(["ARCHIVE", "MODIFY"]);
    expect(
      allowedActions(actions, (p) => p === "device.provision").map(
        (a) => a.action,
      ),
    ).toEqual(["ARCHIVE", "MODIFY"]);
    expect(allowedActions(actions, () => false)).toEqual([]);
  });
});

describe("device form payloads", () => {
  it("builds create and update bodies", () => {
    const f = emptyDeviceForm({
      groupId: "9",
      deviceCode: "GW-01",
      deviceType: "GATEWAY",
      model: "TRB142",
      serial: "SN-1",
      parentDeviceId: "3",
      customFields: { tag: "east" },
    });
    expect(buildCreatePayload(f, [])).toEqual({
      deviceCode: "GW-01",
      deviceType: "GATEWAY",
      model: "TRB142",
      serial: "SN-1",
      parentDeviceId: 3,
    });
    expect(
      buildCreatePayload(f, [
        {
          id: "1",
          key: "tag",
          label: "Tag",
          dataType: "TEXT",
          sortOrder: 0,
          required: false,
          active: true,
        },
      ]),
    ).toMatchObject({ customFields: { tag: "east" } });
    expect(buildUpdatePayload(f, [])).toEqual({
      model: "TRB142",
      serial: "SN-1",
      parentDeviceId: 3,
    });
  });

  it("validates create fields", () => {
    expect(
      validateDeviceForm(emptyDeviceForm(), { mode: "create" }),
    ).toMatchObject({
      groupId: expect.any(String),
      deviceCode: expect.any(String),
      deviceType: expect.any(String),
    });
    expect(
      validateDeviceForm(
        emptyDeviceForm({
          groupId: "1",
          deviceCode: "OK-01",
          deviceType: "GATEWAY",
        }),
        { mode: "create" },
      ),
    ).toEqual({});
  });
});

describe("DeviceFormDialog submit", () => {
  const groups = [{ id: "10", code: "PLANT-01", name: "Plant" }];
  const deviceTypes = [{ code: "GATEWAY", label: "Gateway" }];
  const baseProps = {
    open: true,
    onOpenChange: vi.fn(),
    groups,
    devices: [] as { id: string; label: string; groupId: string }[],
    deviceTypes,
    fieldDefs: [],
    ctx: { token: "t", accountDomain: "acme" },
    onSaved: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("submits create payload via createDevice", async () => {
    const created: DeviceDto = {
      id: 1,
      accountId: 1,
      groupId: 10,
      groupCode: "PLANT-01",
      deviceCode: "GW-NEW",
      deviceType: "GATEWAY",
    };
    vi.mocked(plantpulse.createDevice).mockResolvedValue(created);

    render(
      <DeviceFormDialog
        {...baseProps}
        mode="create"
        defaults={{
          groupId: "10",
          deviceCode: "",
          deviceType: "GATEWAY",
        }}
      />,
    );

    fireEvent.change(screen.getByTestId("device-form-code"), {
      target: { value: "GW-NEW" },
    });
    fireEvent.change(screen.getByTestId("device-form-model"), {
      target: { value: "TRB142" },
    });
    fireEvent.click(screen.getByTestId("device-form-submit"));

    await waitFor(() => {
      expect(plantpulse.createDevice).toHaveBeenCalledWith(
        "10",
        {
          deviceCode: "GW-NEW",
          deviceType: "GATEWAY",
          model: "TRB142",
        },
        baseProps.ctx,
      );
    });
    expect(baseProps.onSaved).toHaveBeenCalledWith(created);
  });

  it("locks identity fields on edit and calls updateDevice", async () => {
    const device: DeviceDto = {
      id: 5,
      accountId: 1,
      groupId: 10,
      groupCode: "PLANT-01",
      deviceCode: "GW-01",
      deviceType: "GATEWAY",
      model: "Old",
      serial: "S1",
    };
    vi.mocked(plantpulse.updateDevice).mockResolvedValue({
      ...device,
      model: "New",
    });

    render(
      <DeviceFormDialog {...baseProps} mode="edit" device={device} />,
    );

    expect(screen.getByTestId("device-form-code")).toBeDisabled();
    expect(screen.getByTestId("device-form-type")).toBeDisabled();
    expect(screen.getByTestId("device-form-group")).toBeDisabled();

    fireEvent.change(screen.getByTestId("device-form-model"), {
      target: { value: "New" },
    });
    fireEvent.click(screen.getByTestId("device-form-submit"));

    await waitFor(() => {
      expect(plantpulse.updateDevice).toHaveBeenCalledWith(
        5,
        {
          model: "New",
          serial: "S1",
          parentDeviceId: null,
        },
        baseProps.ctx,
      );
    });
  });
});
