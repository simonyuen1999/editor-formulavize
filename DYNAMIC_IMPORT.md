# Dynamic imports and Vite chunk-size warnings

## What the warning means

After a production build, Vite reports every chunk whose minified size is larger
than its configured limit. The default limit is **500 kB**, controlled by
`build.chunkSizeWarningLimit`.

This is an advisory warning, not a build failure. When the build ends with
`✓ built in …`, the production files in `dist/` are complete and the
application still runs. A browser can download and parse a large chunk without
special handling.

In this project the warning is typically raised for:

- the main application chunk, which contains the editor, Vue/Vuetify, Cytoscape,
  and shared renderer code; and
- the ELK layout chunk, which is large enough to exceed the limit on its own.

The exact asset names, hashes, and sizes change between builds. A representative
build has produced a main chunk of roughly 2.07 MB minified (about 662 kB
gzipped) and an ELK chunk of roughly 1.43 MB minified (about 444 kB gzipped).
The `cytoscape-elk-*.js` and `cytoscape-dagre-*.js` files are already emitted as
separate chunks: the layout extensions are dynamically imported when a recipe
uses them. The warning does not prevent the editor, renderer, timeline, or
export features from working.

No further dynamic imports are required simply to clear the warning. Ignoring it
is valid when the current load time and bundle size are acceptable.

## Vite's suggestions

Vite's warning lists the following options:

- Using dynamic `import()` to code-split the application.
- Use `build.rolldownOptions.output.codeSplitting` to improve chunking:
  [Rolldown `OutputOptions.codeSplitting`](https://rolldown.rs/reference/OutputOptions.codeSplitting).
- Adjust the chunk-size limit for this warning via `build.chunkSizeWarningLimit`.

### 1. Dynamic `import()` to code-split

Dynamic import loads a module when it is needed rather than including it in the
initial bundle:

```ts
const feature = await import("./someFeature.js");
```

Good candidates are large features that are not needed on first page load or
renderer/layout extensions used only by some recipes. The layout loaders in this
repository already follow this approach, which is why ELK and dagre have their
own chunks.

Adding dynamic imports is a performance optimization. If none are added, the
project still works; more code is downloaded and parsed up front.

### 2. Rolldown code splitting

`build.rolldownOptions.output.codeSplitting` controls how the bundler divides
modules into chunks. It can be used to group shared dependencies more
deliberately or split a large group into smaller files. The available options
are documented in the
[Rolldown reference](https://rolldown.rs/reference/OutputOptions.codeSplitting).

This is also an optimization, not a functional requirement. The current build
already produces the separate Cytoscape layout chunks.

### 3. Raise the warning limit

The warning threshold can be changed in the Vite build configuration, for
example:

```ts
build: {
  chunkSizeWarningLimit: 2500,
},
```

The value is in kB, so `2500` raises the warning threshold to about 2.5 MB. This
**only suppresses the warning**; it does not reduce the download size or parsing
time. It is reasonable when the current chunks are intentionally accepted, but
it should not be treated as a substitute for code splitting.

Any change to the build configuration must preserve the existing plugins and
the `BASE_PATH` handling used for deployment.

## Recommendation for this project

- Do not treat the warning as a build error; the current production build is
  usable as-is.
- Keep the existing dynamic layout imports.
- Consider additional dynamic imports or `codeSplitting` configuration only if
  initial load performance needs improvement.
- Raise `chunkSizeWarningLimit` only to acknowledge an accepted bundle size or
  to keep build logs readable, not to claim that the bundle became smaller.
