# PlantPulse platform docs (canonical)

Workspace: `/Users/prabupadmanathan/Documents/GitHub/plantpulse`

| Document | Description |
|----------|-------------|
| [HLD-PLANTPULSE.md](./HLD-PLANTPULSE.md) | PlantPulse high-level design |
| [LLD-PLANTPULSE.md](./LLD-PLANTPULSE.md) | PlantPulse low-level design (Phase A backend) |
| [HLD-MESSAGE-SERVICE.md](./HLD-MESSAGE-SERVICE.md) | MessageService HLD |
| [LLD-MESSAGE-SERVICE.md](./LLD-MESSAGE-SERVICE.md) | MessageService LLD |
| [HLD-INTEGRATIONS.md](./HLD-INTEGRATIONS.md) | Outbound integrations HLD (Custom REST + PCB/ODAMS) |
| [LLD-INTEGRATIONS.md](./LLD-INTEGRATIONS.md) | Integrations LLD — PlantPulse metadata, MS push, halt/resume |
| [specs/odams/](./specs/odams/) | CPCB OCEMS ODAMS API + user manual (PDF) |
| [EXTENSIBILITY.md](./EXTENSIBILITY.md) | Multi-device / SignalProfile extension model |
| [PROMPT-CUSTOM-UI.md](./PROMPT-CUSTOM-UI.md) | Phase B UI design prompt (updated for live Phase A APIs) |
| [CHAT-CONTEXT-EXPORT.md](./CHAT-CONTEXT-EXPORT.md) | Exported decisions from prior chat (also `.cursor/rules/plantpulse-*.mdc`) |

## Delivery now

**Phase A:** PlantPulse **backend only**. Run with Podman — see root [README.md](../README.md).  
**Postman:** [../postman/PlantPulse-PhaseA.postman_collection.json](../postman/PlantPulse-PhaseA.postman_collection.json)  
**Phase B:** Next.js UI — start from [PROMPT-CUSTOM-UI.md](./PROMPT-CUSTOM-UI.md) (PlantPulse people APIs live; MessageService `/v1` mockable).
