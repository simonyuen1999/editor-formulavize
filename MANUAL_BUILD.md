# Manual build and test guide

## Prerequisites

- Node.js **26 or newer**.
- pnpm **12 or newer**.

The repository's `preinstall` script uses `only-allow pnpm`, so run the commands
below with pnpm rather than npm or yarn.

## Install and build

```powershell
cd <WORK_DIR>\github\editor-formulavize
pnpm install --frozen-lockfile
pnpm build
```

- `pnpm install --frozen-lockfile` installs the exact dependency versions
  recorded in `pnpm-lock.yaml` without changing the lockfile. It is the
  reproducible install to use after pulling changes.
- `pnpm build` first runs `vue-tsc --noEmit` to type-check the project, then runs
  Vite to produce the production files in `dist/`.
- A successful build ends with `✓ built in …` and leaves a complete `dist/`
  directory. Vite's chunk-size warning is advisory, not a failed build; see
  [DYNAMIC_IMPORT.md](DYNAMIC_IMPORT.md) for what it means and the available
  optimization options.

## Development and manual testing

```powershell
pnpm dev --force
```

This starts the Vite development server and forces it to rebuild its optimized
dependency cache. Use `--force` after dependency or renderer changes when the
dev server would otherwise keep serving an older prebundle. Open the local URL
printed by Vite to test the editor and renderers in a browser. Stop the server
with `Ctrl+C`.

## Build for deployment under `/Formulavize/`

The plain `pnpm build` command leaves `BASE_PATH` unset. Vite therefore builds
with base `/`, which is appropriate for a server hosting the app at the domain
root or at a custom root URL.

When the app will be served from `<WEB_ROOT>/Formulavize/`, build with
`BASE_PATH` set to `/Formulavize/` so that the generated HTML references assets
under `/Formulavize/assets/`.

### PowerShell

```powershell
$env:BASE_PATH = '/Formulavize/'
pnpm build
Remove-Item Env:BASE_PATH
```

`Remove-Item Env:BASE_PATH` clears the variable after the build so that later
builds return to the default root path.

### Linux or macOS

For POSIX shells such as bash or zsh:

```sh
export BASE_PATH='/Formulavize/'
pnpm build
```

To return to the default root-path build in the same shell session:

```sh
unset BASE_PATH
```

POSIX shells require no `$` on the variable being assigned and no spaces around
`=`. Use `export BASE_PATH='/Formulavize/'`; `export $BASE_PATH = ...` is not
valid assignment syntax.

After either platform's build, copy the contents of `dist/` to
`<WEB_ROOT>/Formulavize/`.
