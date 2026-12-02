# Changelog

## [2.1.0] — Unreleased candidate

Carries the reviewed MIT-licensed XVibe source and aligns its Core and Node Core dependencies.

## [2.0.9] — Unreleased

- License `@xpell/vibe` under the MIT License starting with this release and
  retain the existing Aime Technologies Ltd. copyright notice from the
  originating XNode source.
- Align the package metadata and README with the MIT license. Retain the
  historical Community License draft in the source repository and omit it from
  the package.
- Keep the existing runtime, exports, and dependency declarations.

Previously published versions retain their original license terms.

## [2.0.8] — 2026-11-13 (unreleased candidate)

- Coordinate XVibe and its Node Core/Core dependencies with the 2.0.8 runtime.
- Carry the existing Planner V2 decision graph, generation handoff, runtime repair and semantic structured-edit capabilities visible in the current source/declarations.
- Correct package license metadata from MIT to `PolyForm-Noncommercial-1.0.0`, matching the existing `license.md` and README, as authorized for this release. The controlling license text is unchanged.
- Include the actual lowercase README/license filenames and this changelog in the publication allowlist.

Compatibility: this preparation introduces no PostgreSQL backend or public API redesign. Existing downstream flows and materialization behavior must be verified against the packed candidate in Gate 3. This candidate is not published; no migration or deployment is authorized.

Validation: coordinated Gate 1 evidence and the Gate 2 rerun are recorded in the release report.
