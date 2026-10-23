# Forest Deploy project rules

- This standalone Next.js app manages deployment requests for multiple independent projects.
- Do not import or synchronize business code or databases across projects.
- Reuse only copied design tokens and generic CSS from dongMng_web; record actual files in docs/DESIGN_GUIDE.md.
- The web and AI must call the same server-side deployment path. Never execute arbitrary commands from HTTP input.
- Production activation must use the existing C:/ForestServer Stage/Activate/Rollback contract, after explicit review and verification.
- Do not expose this app publicly without access control. Never put credentials or service keys in client code or logs.
- Preserve unrelated processes and working trees. No automatic git add-all, commit-all, push, or deploy.
