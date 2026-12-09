# Contributing to Bangkok Plot Check

Thank you for your help. This guide tells you how to set up the project, make a change and open a pull request.

## Before you start

- Read the [README](README.md) and [docs/SPEC.md](docs/SPEC.md). SPEC.md gives each rule and its source.
- For a bug or a wrong rule, open an issue first. Give the plot, the roads, the building type and the clause.
- The tool gives an early answer, not legal advice. A change to a rule needs a source: a clause of the ordinance or a ministerial regulation.

## Set up

You need Node 22.12 or newer.

```bash
git clone https://github.com/sagnik26/bangkok-plot-check.git
cd bangkok-plot-check
npm ci
npm run dev
```

## Make a change

1. Make a branch from `main`. Use `feature/<user>/<topic>`, `fix/<user>/<topic>` or `docs/<user>/<topic>`.
2. Keep one topic in each branch.
3. Add or change a test in `tests/` for each change to the rules, the geometry or the designs.
4. Run the checks below. All must pass.
5. Write the commit message as one sentence in the imperative: "Add the road guess for service lanes".

## Checks

CI runs these checks on each push and pull request. Run them on your computer first.

| Command | What it checks |
|---|---|
| `npm run lint` | ESLint, no warnings allowed |
| `npm run typecheck` | TypeScript types, also in `tests/` |
| `npm run check:layers` | the import order and import cycles |
| `npm test` | all tests |
| `npm run build` | the production build |

## Code rules

- **Imports go one way:** logic → `state` → `components` → `features` → `app`. [docs/IMPORT-RULES.md](docs/IMPORT-RULES.md) gives the full table.
- `src/rules`, `src/geometry` and `src/designs` do not import React or three.js.
- A feature never imports another feature.
- Each legal figure lives in `src/rules/yor9.ts` with its clause. Do not put a rule figure anywhere else.
- `src/designs/check.ts` checks the finished floors with its own geometry. Do not make it trust the generator.
- The 3D view only draws the calculated result. Put no rules in it.

## Writing rules

The README, the files in `docs/` and the text in the tool follow Simplified Technical English, about 80% strict:

- Write a maximum of 20 words in an instruction and 25 words in a description.
- Use the active voice and the imperative for instructions.
- Use one term for one thing: plot (not site), allowed space (not envelope), design (not option), surroundings (not context).
- Keep numbers, clause references and the status of a proposal exactly as they are.

## Pull requests

- Open the pull request against `main`.
- Tell what changed and why, and how you tested it. Add a screenshot for a change to the UI.
- Show UI changes at 1280 px and 1440 px wide. Check that panels do not cover each other.
- Do not commit secrets, `.env` files or screenshots of third-party products.

## License

By contributing, you agree that your contribution is under the [MIT license](LICENSE) of this project.
