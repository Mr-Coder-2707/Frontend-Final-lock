# Hardware Connect

## Provisioning

1. Sign in as a company administrator, manager, or analyst and open **Hardware Connect**.
2. Register a device ID, display name, and a facility already listed in Company Settings.
3. Copy the generated token immediately. CARBONA stores only its SHA-256 digest and will not show the token again.
4. Store the token in ESP32 secure storage and send it only over HTTPS in the `Authorization: Bearer <token>` header.

The viewer is a provisional concept model. A production PCB reference, enclosure dimensions, component list, and wiring diagram are needed before the 3D model can be physically accurate.

## Telemetry endpoint

`POST /api/v1/devices/data`

```json
{
  "device_id": "ESP32-001",
  "timestamp": "2026-12-26T10:00:00Z",
  "voltage": 220.5,
  "current": 3.2,
  "power": 705.6,
  "energy_kwh": 12.45,
  "temperature": 28.5,
  "humidity": 55.2,
  "occupancy": true,
  "light_level": 650
}
```

At least one measurement is required. Numbers must be finite and nonnegative except temperature, which is accepted from -80 to 100 °C; humidity must be from 0 to 100%. Timestamps must be ISO 8601 with a zone, no more than one minute in the future, and no older than 31 days. Duplicate `(device_id, timestamp)` readings return `409 DUPLICATE_READING`. Ingestion is limited to 120 requests per minute per device.

## API routes

- `GET /api/v1/devices` lists the signed-in company's devices and recent readings.
- `POST /api/v1/devices` registers a device; session auth and operational write role required. The response contains the one-time token.
- `PATCH /api/v1/devices/:id` updates name, owned facility, and simple configuration values; session auth and operational write role required.
- `POST /api/v1/devices/data` accepts device-token-authenticated telemetry.

Carbon emissions are not inferred from telemetry. The current product has no approved facility-specific electricity emission factor mapping, so AI analysis explains sensor patterns and missing data without presenting an unsupported emissions calculation. No physical device was available for connectivity verification.
