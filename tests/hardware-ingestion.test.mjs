import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  deviceReadingSchema,
  hashDeviceToken,
  matchesDeviceToken,
  parseDeviceTelemetryPayload,
} from "../src/lib/hardware/ingestion.ts";
import {
  classifyDeviceApiError,
  deviceConfigSchema,
  formatDeviceConfig,
  formatUptime,
  getConnectionQuality,
  parseDeviceConfigText,
  resolveInitialFacility,
  splitStoredDeviceConfig,
} from "../src/lib/hardware/config.ts";
import { classifyPrismaError } from "../src/lib/hardware/api-error.ts";

const valid = {
  device_id: "ESP32-001",
  timestamp: "2026-12-26T10:00:00Z",
  voltage: 220.5,
  current: 3.2,
  power: 705.6,
  energy_kwh: 12.45,
  temperature: 28.5,
  humidity: 55.2,
  occupancy: true,
  light_level: 650,
};

test("accepts the documented flat ESP32 telemetry contract", () => {
  assert.equal(deviceReadingSchema.safeParse(valid).success, true);
  const parsed = parseDeviceTelemetryPayload(valid);
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.device_id, "ESP32-001");
    assert.equal(parsed.data.power, 705.6);
  }
});

test("accepts nested readings payload with optional diagnostics metadata", () => {
  const nested = {
    deviceId: "ESP32-PLANT-01",
    timestamp: "2026-12-28T20:00:00Z",
    readings: {
      temperature: 25.6,
      humidity: 48,
      voltage: 3.3,
      power: 125.4,
      energy_kwh: 1.5,
    },
    diagnostics: {
      rssi: -58,
      ip: "192.168.1.42",
      firmware: "1.0.0",
      uptimeSec: 3600,
    },
  };
  const parsed = parseDeviceTelemetryPayload(nested);
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.device_id, "ESP32-PLANT-01");
    assert.equal(parsed.data.temperature, 25.6);
    assert.equal(parsed.data.humidity, 48);
    assert.equal(parsed.data.power, 125.4);
    assert.equal(parsed.data.energy_kwh, 1.5);
    assert.deepEqual(parsed.data.diagnostics, {
      rssi: -58,
      ip: "192.168.1.42",
      firmware: "1.0.0",
      uptimeSec: 3600,
    });
  }
  assert.equal(
    parseDeviceTelemetryPayload({
      deviceId: "ESP32-EMPTY",
      timestamp: "2026-12-28T20:00:00Z",
      readings: {},
    }).success,
    false,
  );
});

test("rejects empty, invalid, non-finite and out-of-range telemetry", () => {
  assert.equal(deviceReadingSchema.safeParse({ device_id: valid.device_id, timestamp: valid.timestamp }).success, false);
  assert.equal(deviceReadingSchema.safeParse({ ...valid, voltage: -1 }).success, false);
  assert.equal(deviceReadingSchema.safeParse({ ...valid, humidity: 101 }).success, false);
  assert.equal(deviceReadingSchema.safeParse({ ...valid, occupancy: "yes" }).success, false);
  assert.equal(deviceReadingSchema.safeParse({ ...valid, timestamp: "yesterday" }).success, false);
});

test("device tokens are stored as digests and matched without plain text persistence", () => {
  const token = "cb_this-is-a-test-token";
  const digest = hashDeviceToken(token);
  assert.notEqual(digest, token);
  assert.equal(matchesDeviceToken(token, digest), true);
  assert.equal(matchesDeviceToken(`${token}-wrong`, digest), false);
});

test("splits reserved _meta diagnostics from user configuration safely", () => {
  const stored = JSON.stringify({
    intervalSec: 15,
    _meta: { rssi: -61, firmware: "1.2.0", ip: "10.0.0.5" },
  });
  const { userConfig, diagnostics } = splitStoredDeviceConfig(stored);
  assert.deepEqual(userConfig, { intervalSec: 15 });
  assert.deepEqual(diagnostics, { rssi: -61, firmware: "1.2.0", ip: "10.0.0.5" });
  assert.equal(formatDeviceConfig(stored), '{\n  "intervalSec": 15\n}');
  assert.equal(formatDeviceConfig(""), "{}");
  assert.equal(formatDeviceConfig("not-json"), "{}");

  const stripped = parseDeviceConfigText('{"intervalSec": 10, "_meta": {"rssi": -1}}');
  assert.equal(stripped.ok, true);
  if (stripped.ok) {
    assert.deepEqual(stripped.value, { intervalSec: 10 });
    assert.equal("_meta" in stripped.value, false);
  }
});

test("validates device configuration JSON and supports key removal via full object replacement", () => {
  const full = parseDeviceConfigText('{"intervalSec": 30, "mode": "eco", "alerts": true}');
  assert.equal(full.ok, true);
  if (full.ok) {
    assert.deepEqual(full.value, { intervalSec: 30, mode: "eco", alerts: true });
  }

  const reduced = parseDeviceConfigText('{"intervalSec": 60}');
  assert.equal(reduced.ok, true);
  if (reduced.ok) {
    assert.deepEqual(reduced.value, { intervalSec: 60 });
    assert.equal("mode" in reduced.value, false);
    assert.equal("alerts" in reduced.value, false);
  }

  assert.deepEqual(parseDeviceConfigText("{bad json"), { ok: false, error: "INVALID_JSON" });
  assert.deepEqual(parseDeviceConfigText("[]"), { ok: false, error: "INVALID_CONFIG_OBJECT" });
  assert.deepEqual(parseDeviceConfigText("null"), { ok: false, error: "INVALID_CONFIG_OBJECT" });
  assert.deepEqual(parseDeviceConfigText('"text"'), { ok: false, error: "INVALID_CONFIG_OBJECT" });
  assert.deepEqual(parseDeviceConfigText('{"nested": {"a": 1}}'), { ok: false, error: "INVALID_CONFIG_VALUE" });

  const tooMany = Object.fromEntries(Array.from({ length: 31 }, (_, i) => [`k${i}`, i]));
  assert.deepEqual(parseDeviceConfigText(JSON.stringify(tooMany)), { ok: false, error: "TOO_MANY_KEYS" });
  assert.equal(deviceConfigSchema.safeParse({ emptyOk: true }).success, true);
});

test("computes connection quality and uptime formatting accurately", () => {
  assert.equal(getConnectionQuality(false, -40), "offline");
  assert.equal(getConnectionQuality(true, -50), "excellent");
  assert.equal(getConnectionQuality(true, -62), "good");
  assert.equal(getConnectionQuality(true, -74), "fair");
  assert.equal(getConnectionQuality(true, -88), "poor");
  assert.equal(getConnectionQuality(true, null), "good");

  assert.equal(formatUptime(null), "—");
  assert.equal(formatUptime(95), "1m 35s");
  assert.equal(formatUptime(3665), "1h 1m");
  assert.equal(formatUptime(90_000), "1d 1h");
});

test("synchronizes facility state after async user load without overwriting intentional selection", () => {
  assert.equal(resolveInitialFacility("", ["FAC-1", "FAC-2"], false), "FAC-1");
  assert.equal(resolveInitialFacility("FAC-2", ["FAC-1", "FAC-2"], true), "FAC-2");
  assert.equal(resolveInitialFacility("REMOVED", ["FAC-1", "FAC-2"], true), "FAC-1");
  assert.equal(resolveInitialFacility("FAC-1", [], false), "");
  assert.equal(resolveInitialFacility("FAC-1", [], true), "");
});

test("classifies API and database errors without exposing internal details", () => {
  assert.equal(classifyDeviceApiError({ status: 401, code: "UNAUTHORIZED" }), "unauthorized");
  assert.equal(classifyDeviceApiError({ status: 403, code: "FORBIDDEN" }), "forbidden");
  assert.equal(classifyDeviceApiError({ status: 404, code: "NOT_FOUND" }), "not_found");
  assert.equal(classifyDeviceApiError({ status: 500, code: "INTERNAL_ERROR" }), "server");
  assert.equal(classifyDeviceApiError({ status: 503, code: "DATABASE_UNAVAILABLE" }), "db_unavailable");
  assert.equal(classifyDeviceApiError({ status: 503, code: "DATABASE_SCHEMA_OUTDATED" }), "schema_outdated");
  assert.equal(classifyDeviceApiError({ status: 0, code: "NETWORK_ERROR" }), "network");
  assert.equal(classifyDeviceApiError({ status: 0, code: "REQUEST_TIMEOUT" }), "network");

  assert.deepEqual(classifyPrismaError({ code: "P1001" }), { status: 503, code: "DATABASE_UNAVAILABLE" });
  assert.deepEqual(classifyPrismaError({ code: "P2021" }), { status: 503, code: "DATABASE_SCHEMA_OUTDATED" });
  assert.deepEqual(classifyPrismaError({ code: "P2022" }), { status: 503, code: "DATABASE_SCHEMA_OUTDATED" });
  assert.deepEqual(classifyPrismaError({ code: "P2025" }), { status: 404, code: "NOT_FOUND" });
  assert.deepEqual(classifyPrismaError(new Error("sensitive SQL query")), { status: 500, code: "INTERNAL_ERROR" });
});

test("control center modules preserve security, 3D fallback, and dual-axis contracts", () => {
  const pageSource = readFileSync(new URL("../src/components/app/hardware-connect-page.tsx", import.meta.url), "utf8");
  const boardSource = readFileSync(new URL("../src/components/app/hardware/esp32-board-3d.tsx", import.meta.url), "utf8");
  const wizardSource = readFileSync(new URL("../src/components/app/hardware/provisioning-wizard.tsx", import.meta.url), "utf8");
  const rotateSource = readFileSync(new URL("../src/app/api/v1/devices/[id]/rotate-token/route.ts", import.meta.url), "utf8");

  assert.match(boardSource, /class ViewerErrorBoundary extends Component/);
  assert.match(boardSource, /webglcontextlost/);
  assert.match(boardSource, /ESP-WROOM-32 RF Module/);
  assert.match(boardSource, /2\.4 GHz PCB Antenna/);
  assert.match(boardSource, /USB-C Connector/);
  assert.match(boardSource, /38-Pin GPIO Headers/);

  assert.match(pageSource, /yAxisId="power"/);
  assert.match(pageSource, /yAxisId="temperature"/);
  assert.match(pageSource, /hardware\.humidity[\s\S]*icon: Droplets/);
  assert.match(pageSource, /simulationBanner/);
  assert.match(pageSource, /rotate-token/);

  assert.match(wizardSource, /VERIFICATION_TIMEOUT_MS = 60_000/);
  assert.match(wizardSource, /setWifiPassword\(""\)/);
  assert.doesNotMatch(wizardSource, /body:\s*\{[^}]*wifiPassword/);

  assert.match(rotateSource, /canMutateOperationalData\(user\.role\)/);
  assert.match(rotateSource, /companyId: user\.companyId/);
  assert.match(rotateSource, /hashDeviceToken\(token\)/);
});
