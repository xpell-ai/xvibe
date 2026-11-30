# @xpell/vibe

## Unreleased 2.0.9

This release uses the [MIT License](./license.md). See the
[changelog](./CHANGELOG.md) for the scope of the license change.

XVibe is the server-side generation, planning, intent, and structured editing module for Xpell.

It provides the `xvibe` XModule used by Vibe-enabled Xpell servers for application generation, planning flows, Project Memory-aware guidance, conversation state, artifact execution, and deterministic structured view editing.

## Status

`@xpell/vibe` is distributed as a separate package and is a runtime
dependency of the full `@xpell/node` distribution. XNode uses it for Planning.
Applications that use the `xvibe` module declare `@xpell/vibe` directly and
register `XVibeModule` explicitly:

```ts
import { XNode } from "@xpell/node";
import { XVibeModule } from "@xpell/vibe";

const node = new XNode();

await node.start({
  _modules: [
    new XVibeModule()
  ]
});
```

## What XVibe Does

XVibe is an orchestration layer for AI-assisted Xpell development. It is responsible for:

- intent analysis through ordered XVibe processors;
- app and view planning;
- Project Memory-aware recommendations;
- conversation and run archive management;
- artifact planning and execution;
- deterministic structured view edits through Xpell module commands;
- mutation-plan execution through explicit XCommands;
- integration with Xpell modules such as `server-xvm`, `xai`, `entity-manager`, `module-creator`, and `wormholes` through `_x.execute(...)`.

XVibe is not:

- a browser UI runtime;
- a database;
- a replacement for `@xpell/node`;
- a standalone app host.

## Package Usage

For local 2.0.9 development, use the coordinated Xpell workspace packages.
After 2.0.9 is available, Vibe-enabled server projects can install it with:

```bash
pnpm add @xpell/vibe@2.0.9
```

Register `XVibeModule` with `XNode.start({ _modules })` as shown above.

## Licensing

The [MIT License](./license.md) applies starting with `@xpell/vibe@2.0.9`.
Keep the copyright and permission notices with redistributed copies or
substantial portions. Previously published versions retain the terms in their
own artifacts. The published 2.0.8 package uses PolyForm Noncommercial 1.0.0.

## Development

Build the package:

```bash
pnpm build
```

The package exports:

- `@xpell/vibe`
- `@xpell/vibe/XVIBE`
- `@xpell/vibe/XVIBE/*`

## Notes

This package expects to run inside an Xpell server runtime. It communicates with other Xpell capabilities through `_x.execute(...)` rather than direct server implementation imports.

