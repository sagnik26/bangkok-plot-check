# Import rules for `src/`

Status on 8 Dec 2026: in force. `tests/layers.test.ts` checks these rules. CI runs the check on each push and pull request.

[TECH.md](TECH.md) gives the folder structure.

## The rule

Imports go in one direction: from a low layer to a high layer. A file never imports from a higher layer.

| Layer | Folder | Can import |
|---|---|---|
| 0 | `rules/` | nothing in `src/` |
| 1 | `geometry/` | `rules/` |
| 2 | `designs/` | `rules/`, `geometry/` |
| 2 | `site/` | `rules/`, `geometry/` |
| 3 | `worker/` | layers 0–2 |
| 4 | `state/` | layers 0–3 |
| 5 | `components/` | layers 0–4 |
| 6 | `features/<name>/` | layers 0–5 and its own folder |
| 7 | `app/` | all layers |

`src/main.tsx` starts the app. It can import from any layer.

## Details

1. A folder can always import its own files.
2. Two folders on the same layer cannot import each other. For example, `designs/` and `site/` stay apart.
3. Each folder in `features/` is a separate unit. A feature never imports another feature.
4. Files outside `src/`, for example `constants/data/`, are not part of the rule.
5. The layer check reads static imports, dynamic `import()` and `new URL()` paths.

## No import cycles

Two files must not import each other, directly or through other files. The layer rule stops cycles between folders. A second check stops cycles between files in the same folder.

- The check follows static imports only. A dynamic `import()` loads later, so it cannot make a cycle at load time.
- The check ignores `import type`. TypeScript removes it from the JavaScript.
- A failure gives the cycle, for example `state/solver.ts → state/layout.ts → state/solver.ts`.

To remove a cycle, move the shared part to a third file that both files import.

## Why

- The rules and the geometry stay plain TypeScript. Tests run them without a browser.
- The worker bundle contains the calculation only. It contains no React code.
- A change in the UI cannot break the calculation.
- A cycle between two folders cannot occur.

## When the rule blocks an import

| Problem | Fix |
|---|---|
| A feature needs a part of another feature | Move that part to `components/` (UI) or `state/` (data and logic). |
| `state/` needs a value from a feature | Move the value to `state/`. The feature then imports it from there. |
| Logic code needs the store | Give the value to the function as an argument. Do not import the store. |
| You add a new top folder in `src/` | Add the folder to `LAYER` in `tests/layers.test.ts`. The test fails until you do. |

## Run the check

```sh
npm run check:layers
```

The command runs `tests/layers.test.ts` only: the layer rule and the cycle check. A layer failure gives the file, the import and the two units, for example `state → features/map`.

## Checks in CI

`.github/workflows/ci.yml` runs on each pull request and on each push to `main`:

| Step | Command |
|---|---|
| Lint | `npm run lint` (ESLint, no warnings allowed) |
| Type check | `npm run typecheck` |
| Import rules and cycles | `npm run check:layers` |
| Tests | `npm test` |
| Build | `npx vite build` |
| Commit messages (pull requests only) | fails when a commit names Claude as a co-author |
