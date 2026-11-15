<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep outbound integration domain and sample ledger logic in a browser-safe module, with focused configuration and audit components; this keeps the UI extensible without coupling it to a connector implementation.
- Keep integrations as an explicitly simulated frontend prototype until PlantPulse and MessageService are connected; never send telemetry or retain credentials in browser storage.
