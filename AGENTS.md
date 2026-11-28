# UrbanKind project guidance

Work in this monorepo, not the adjacent `ukc` or `ukl` design-reference folders. Read README.md and docs/ARCHITECTURE.md first. This is a multi-city civic impact network, not a Pune-only reporting portal.

- Keep route/page composition separate from domain workflows and provider adapters.
- API authorization, selected-city filtering, lifecycle transitions and ownership checks belong on the server.
- Seeded records use normal discovery, counts and workflows. Preserve their existing content remarks and provenance without adding seed-specific restrictions. Do not fabricate payments, organisation verification, AI availability or completion evidence.
- Keep provider secrets server-side. Preserve existing `.env` values and never print credentials.
- Keep the landing page, citizen application, organisation workspace and admin experience visually consistent while fitting their different tasks.
- Maintain keyboard focus, loading/error/empty states and tablet/mobile navigation.
- Use UTF-8 when writing files on Windows.
- Validate with `pnpm typecheck`, the isolated lifecycle suite and an appropriate production build. See docs/TESTING.md for the credential-free provider simulation.
- Do not run seed or migrations against an unrelated database. The test suite owns only its randomly named `uk_test_*` schema and test upload directory.
