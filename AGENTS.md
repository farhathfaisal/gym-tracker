<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## UI SDK + shadcn

Before using ui-sdk or shadcn components:

1. Follow the ui-sdk skill if installed (`.agents/skills/ui-sdk`), and read `node_modules/@ui-sdk/react/docs/llms.txt`.
2. Follow the shadcn skill if installed (`.agents/skills/shadcn`), especially `rules/ui-sdk.md` — this project uses `--base ui-sdk` (`components.json` style `ui-sdk-mira`).
3. To build a new primitive, search `node_modules/@ui-sdk/react/docs/core.md` by heading, and read `rendering.md` next to it.
4. Keep `@layer ui-sdk;` as the first line of `src/app/globals.css`.
5. Import components from `@/components/ui/*` or `@ui-sdk/react/<name>` entries — never a package root import.
6. Use `render` (not `asChild`) for composition. No TooltipProvider / DirectionProvider.
