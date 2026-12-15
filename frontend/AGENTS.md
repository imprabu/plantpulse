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
- Use shared CSS surface utilities and the Panel primitive for console tiles; shared styling keeps modular layouts consistent across themes.
- Keep account discovery and host resolution in a browser-safe domain module; the prototype uses a retained account query on preview hosts, while exact product subdomains take precedence, without claiming cross-origin authentication.
- Account changes reset in-memory console rows to that account's seed scope before rendering; this prevents displaying another account's data during navigation.
- Keep the session context and hook in a non-component module, with a component-only provider and compatibility exports; stable context identity prevents provider/consumer mismatches during preview refreshes.
