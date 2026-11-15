# Extensibility model — multi-domain device monitoring

| Field | Value |
|-------|-------|
| Status | Locked product direction |
| Product | **PlantPulse** = multi-tenant signal & device monitoring platform |
| Pilot vertical | STP/WTP (UV500 + TRB142) — **first profile**, not the product ceiling |

## 1. Product intent

PlantPulse monitors **any device that sends signals**: industrial analysers, servers, DevOps/build machines, test harnesses, medical analysers, IoT sensors, edge gateways, etc.

The platform must stay **extendable by configuration and profiles**, not by forking the core for each vertical.

## 2. Stable core (does not change per device type)

| Layer | Stable concept |
|-------|----------------|
| Tenancy | Account → Site → members/roles (Account Admin / Admin / User) |
| Auth | Same user JWT/cookie to PlantPulse + MessageService `/v1`; Channel S2S for authz |
| Ingest path | MQTT preferred, REST fallback |
| Storage | Raw envelope + normalized measurements (Timescale) keyed by account/site/device |
| Console IA | Auth, sites, members, devices, measurements, settings |

## 3. Extension points (change per device / vertical)

```text
DeviceType          e.g. GATEWAY | SERVER | HARNESS | MEDICAL_ANALYSER | CUSTOM
Device              instance under a Site (code, model, status, credentials)
SignalProfile       versioned decode/normalize contract (e.g. uv500-v1, host-metrics-v1)
MetricCatalog       parameter names, units, display labels, chart defaults
CapabilityFlags     what the console shows (provision cert, Modbus RO, agent install, …)
```

### Hierarchy (generic)

```text
Account
  └── Site                    (plant, DC, lab, clinic, project, …)
        └── Device            (gateway, server, harness, analyser, …)
              └── optional child Device / Channel / Probe
                    (e.g. TRB142 → UV500; or host → process)
```

STP/WTP maps as: Site = plant, Device = TRB142 gateway, child = UV500 analyser, profile = `uv500-v1`.

### Signal profile contract

Each ingest message carries `profileVersion`. MessageService:

1. Resolves device identity (mTLS / device token)  
2. Loads the bound **SignalProfile**  
3. Validates + decodes payload → normalized measurements  
4. Stores raw + metrics  

Adding a new domain = **new profile + registry metadata**, not a new microservice.

| Example profile | Domain | Typical metrics |
|-----------------|--------|-----------------|
| `uv500-v1` | Water analyser (pilot) | COD, BOD, pH, … |
| `host-metrics-v1` | Servers / DevOps machines | CPU, mem, disk, uptime |
| `harness-run-v1` | Test harness | run status, pass/fail, duration |
| `medical-analyser-v1` | Medical lab device | ordered panels / instrument status |

## 4. What stays domain-agnostic in UI

- Sites, members, roles, last-seen, stale/offline  
- Device list with **type** badge and status  
- Measurement explorer driven by **metric catalog from profile** (filters + charts)  

Domain-specific copy (e.g. “COD”) comes from the profile catalog, not hardcoded product strings—except pilot defaults for STP/WTP.

## 5. Non-goals of extensibility (for now)

- One shared DB across PlantPulse and MessageService  
- Arbitrary remote Modbus **writes** or shell exec from cloud  
- Separate product codebases per vertical  

## 6. Pilot vs platform

| Now (pilot) | Later (extend) |
|-------------|----------------|
| Ship UV500 + TRB142 end-to-end | Register new `DeviceType` + `SignalProfile` |
| UI labels can say plant/analyser | UI reads catalog; multi-type device screens |

## 7. Related docs

- [HLD-PLANTPULSE.md](./HLD-PLANTPULSE.md) / [LLD-PLANTPULSE.md](./LLD-PLANTPULSE.md)  
- [HLD-MESSAGE-SERVICE.md](./HLD-MESSAGE-SERVICE.md) / [LLD-MESSAGE-SERVICE.md](./LLD-MESSAGE-SERVICE.md)  
- [PROMPT-CUSTOM-UI.md](./PROMPT-CUSTOM-UI.md)  
