# Build progress

Spec: `JOB_MAILER_BUILD_PROMPT.md` (§15 build order, §0.1 workflow).

| # | Feature | Status | Merge commit | Tag | Tests |
|---|---------|--------|--------------|-----|-------|
| 01 | Scaffold | ✅ | (direct on main) | v0.01 | lint, typecheck, 4 env tests pass |

## Blocked

- **GitHub push:** no `gh` CLI and SSH to GitHub is rejected on this Mac; no repo URL yet. The user chose to build locally first. Branches, merges and tags are made locally; push them all with `git push -u origin --all && git push origin --tags` once access works.
