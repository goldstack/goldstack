# Next.js Should Be Latest Version

Before proceeding, check the version gating (see `instructions/goldstack/version-gating.md`). If the installed Next.js version was last bumped less than 60 days ago, treat this task as a no-op and do not produce any changes.

The `.syncpackrc.js` configuration in this monorepo has an empty `versionGroups` array, which means packages are not required to use the same version of a dependency. In principle, each package using `next` could be upgraded independently. However, this workspace currently uses only one Next.js version across all packages, which is the typical pattern for Goldstack template users — and the assumption of this task is that the same holds at the time it is run.

The update commands, standard checks and tests are defined in `instructions/goldstack/maintenance/next_js_should_be_latest_version.md`; follow that task after confirming the repository assumption above. `yarn up` is project-wide, so run its commands from the repository root instead of changing into each package.

1. Identify all packages that depend on `next` and confirm they all use the same version range:
   ```
   grep -r "\"next\"" --include="package.json" --exclude-dir=node_modules
   ```

2. Re-run the grep from step 1 after updating to confirm all packages now reference the new version.

