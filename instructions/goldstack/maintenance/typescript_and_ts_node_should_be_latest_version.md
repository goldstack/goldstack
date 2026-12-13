# TypeScript and ts-node Should Be Latest Version

Before proceeding, check the version gating (see `instructions/goldstack/version-gating.md`). If the installed TypeScript version was last bumped less than 60 days ago, treat this task as a no-op and do not produce any changes.

1. Update TypeScript and ts-node to the latest **minor/patch** version within the major currently declared in the repository. Never change the TypeScript major version in this task. The reference is whatever major version the repository being maintained is currently on, not a fixed major: this repository and its templates are on `^6`, so the update resolves to `typescript@^6` here, while a client repository still on `^5` must keep `typescript@^5`.

   Read the major from the range already declared for `typescript`, then pass that major explicitly:
   ```
   TYPESCRIPT_RANGE=$(for f in package.json packages/*/package.json workspaces/*/package.json workspaces/*/packages/*/package.json; do
     [ -f "$f" ] || continue
     v=$(jq -r '(.dependencies.typescript // .devDependencies.typescript) // empty' "$f")
     [ -n "$v" ] && echo "$v" && break
   done)
   TYPESCRIPT_MAJOR=$(echo "$TYPESCRIPT_RANGE" | sed -E 's/^[^0-9]*([0-9]+).*/\1/')
   yarn up "typescript@^${TYPESCRIPT_MAJOR}" ts-node
   ```
   The explicit major is required. A bare `yarn up typescript` resolves to the `latest` dist-tag, which may be a different major (currently TypeScript 7). Updating to `latest` or to any other major is a separate, manual task and must not be done here, because it would force a major upgrade on repositories that intentionally stay on an older major.

   Note that a repository declaring a caret range such as `"typescript": "^6"` is already tracking the newest 6.x, because the caret range floats and the lockfile resolves it. In that case this task is a no-op and produces no changes; confirm it and record the no-op rather than inventing a version to bump.

2. Run the standard checks (see `instructions/goldstack/patching.md`):
   ```
   yarn ensure-no-package-mismatches && yarn clean && yarn format && yarn lint && yarn compile
   ```

3. If `yarn compile` fails after the upgrade:
   - Do **not** modify `tsconfig*.json` files — tsconfig changes are out of scope for this task.
   - Do **not** commit generated files (`*.d.ts`, `*.js`, `*.js.map`, `*.tsbuildinfo`, `dist/`, `build/`).
   - Revert the upgrade, leave a comment on the PR explaining that the latest patch/minor in the current major breaks the codebase, and close the task. A major-version migration can be handled as a dedicated task.

   `yarn compile` is incremental and may report success without re-checking packages whose dependency types changed. Always run it against a clean build before concluding that the bump is safe.