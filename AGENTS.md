# Forest Deploy project rules

- This standalone Next.js app manages deployment requests for multiple independent projects.
- Do not import or synchronize business code or databases across projects.
- Reuse only copied design tokens and generic CSS from dongMng_web; record actual files in docs/DESIGN_GUIDE.md.
- The web and AI must call the same server-side deployment path. Never execute arbitrary commands from HTTP input.
- Production activation must use the existing C:/ForestServer Stage/Activate/Rollback contract, after explicit review and verification.
- Do not expose this app publicly without access control. Never put credentials or service keys in client code or logs.
- Preserve unrelated processes and working trees. No automatic git add-all, commit-all, push, or deploy.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
