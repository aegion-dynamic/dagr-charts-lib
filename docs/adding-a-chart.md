# Adding a chart

A new chart touches these places, in this order. `npm run check` catches most misses.

1. **Catalogue entry** — `src/widgets/catalogue.json`: `type` (`<family>@1`), label, group, description, `component`,
   `chartKind` (or `null`), `palette`, `defaultSize`, `limit`, `channels` (name, label, kind, required, roles),
   `options`, `defaults`, and `validation` (`needsData`, `encodingRoles`, `requiredEncoding`, `ratio`, `filter`).
   Raw-row widgets (one row per item or event) set `raw` and, if they sort, `raw.orderBy`.
2. **Logic** — pure functions in `src/logic/` with tests (binning, layout, parsing options). No React.
3. **Component** — `src/components/widgets/<Name>Widget.tsx`, exported from `src/components/widgets/index.ts`.
   Its first doc comment starts with ``` `<type>` — ``` and describes data, options and gestures: it becomes the
   Behaviour section of `docs/components.md`. Follow the rules at the top of that file (presentational, never colour
   alone, table view, palette order, shared loading / empty / error states via `WidgetBodyState`).
4. **Stories** — `stories/<Name>.stories.tsx` with fixtures, including loading, empty, error and dark.
5. **Chart-spec kind** (when other producers should emit it) — `src/spec/schema.ts` (Zod), cross-field rules in
   `src/spec/validate.ts`, tests, an example in `examples/charts/`, a section in `docs/chart-spec.md`, and the
   mapping in `src/components/DagrChart.tsx` + [mapping.md](mapping.md). New kinds are a minor spec version.
6. **Python** — `normalize_*` helpers that must agree with TS get a shared fixture test in `python/tests`.
7. Regenerate: `npm run schema && npm run tokens && npm run docs`, then `npm run check`.
8. Tag a release; bump the tag in each app that should get it.

In dagr-template, the validators and the builder read the catalogue, so step 1 is the only place a new type is listed.
