# Session provider refresh fix
- [x] Reproduce the provider/consumer mismatch across preview refresh versions.
- [x] Separate stable context from the refreshed provider component.
- [x] Verify the same reproduction, account sign-in/navigation, and session regression tests.

# Account-aware sign-in
- [x] Add active-account selection after subdomainless demo sign-in.
- [x] Model active memberships per email, including multiple accounts for the same email.
- [x] Skip selection on an exact account host and retain account context across navigation.
- [x] Verify both paths, account scoping, and mobile/light layouts.

# Bento UI alignment
- [x] Apply shared Bento surfaces and spacing in both themes.
- [x] Arrange dashboard and integration summaries into modular grids.
- [x] Verify desktop/mobile layouts and existing console controls.

## Integration UI alignment
- [x] Cross-check CPCB fields and validation against the supporting ODAMS API document and user manual.
- [x] Align connector configuration and site/device/parameter bindings with the HLD and LLD.
- [x] Add halt/resume, archive and write-only credential replacement UI.
- [x] Align payload previews and delivery diagnostics; preserve retention messaging.
- [x] Verify creation, editing, role/site scoping, halt/resume and dark/light layouts.