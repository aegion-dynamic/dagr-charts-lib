# @dagr/charts-lib

The DAGR chart kit, shared by every DAGR app (dagr-template, dagr-charts, …):

| Part | Import | What it is |
| :--- | :--- | :--- |
| Chart spec | `@dagr/charts-lib/spec` | `dagr-chart-spec` v1.1: a library-neutral JSON format for one chart (or a dashboard of them). Zod schema, types, `parseSpec` / `validateSpec`, format DSL, colour model, themes. [chart-spec.md](docs/chart-spec.md) |
| Widget catalogue | `@dagr/charts-lib/widgets`, `catalogue.json` | Every dashboard widget type (`chart.flow@1`, `table.events@1`, …): channels, column roles, options, defaults, validation rules. Builders, validators (TS and Python) and docs read it. [components.md](docs/components.md) |
| Logic | `@dagr/charts-lib/logic` | React-free chart logic: stage binning and flow layout, severity reading, waterfall / funnel / heatmap / treemap shaping, value and date formatting. |
| Components | `@dagr/charts-lib/components` | The React widgets (Recharts 3), `StaticWidget` (render one widget from rows) and `DagrChart` (render a chart-spec document). |
| Theme | `@dagr/charts-lib/theme.css`, `tokens.json` | Carbon tokens, the Tailwind v4 mapping the components use, and the chart palette (light + dark). |
| Python | `python/` (`dagr_charts_lib`) | The catalogue, tokens and JSON Schemas for Python services, plus `normalize_severity`. |

How the two specs relate: [mapping.md](docs/mapping.md). Adding a chart: [adding-a-chart.md](docs/adding-a-chart.md).

## Install

The package ships TypeScript source and is installed from git by tag:

```json
"@dagr/charts-lib": "git+https://github.com/aegion-dynamic/dagr-charts-lib.git#v0.1.1"
```

The repo is private: CI, Amplify and Docker builds need a token with read access (for example
`git config --global url."https://x-access-token:${GH_TOKEN}@github.com/".insteadOf "https://github.com/"` before `npm ci`).

Peer dependencies: React 19, Recharts 3, Zod 4, Tailwind CSS 4, lucide-react, clsx, tailwind-merge,
class-variance-authority, cmdk, date-fns, react-day-picker, and the Radix hover-card, popover, slot and icons packages.

### Next.js

```js
// next.config.mjs
export default { transpilePackages: ["@dagr/charts-lib"] };
```

### CSS (Tailwind v4)

```css
@import "tailwindcss";
@import "@dagr/charts-lib/theme.css";
@source "../node_modules/@dagr/charts-lib/src";
```

Without the `@source` line Tailwind never sees the classes the components use and drops them.
The theme's Carbon tokens are wrapped in `:where()`, so tokens the app defines win. Dark mode is the
`.dark` class (Carbon g100); `data-carbon-theme="g10" | "g90"` picks the other Carbon themes on a subtree.

### Vitest

Apps that test code importing the components inline the package: `test.server.deps.inline: ["@dagr/charts-lib"]`.

## Use

One widget from rows you already have:

```tsx
import { StaticWidget } from "@dagr/charts-lib/components";

<StaticWidget
  spec={{ type: "chart.flow@1", title: "Article pipeline",
          encoding: { category: "stage", label: "title" },
          options: { stages: ["Draft", "Edit", "Published"] } }}
  rows={articles}
  onEvent={(event, payload) => console.log(event, payload)}
/>
```

A chart-spec document (from a backend or an agent):

```tsx
import { parseSpec } from "@dagr/charts-lib/spec";
import { DagrChart } from "@dagr/charts-lib/components";

<DagrChart spec={parseSpec(json)} />
```

`DagrChart` renders `process`, `events`, `funnel` and `table` documents today; other kinds show a notice.

Inside a dashboard renderer, fill your registry with the shipped widgets and add your own:

```ts
import { createWidgetRegistry, registerChartWidgets } from "@dagr/charts-lib/components";

const registry = createWidgetRegistry();
registerChartWidgets(registry);              // every catalogue type with a component
registry.register({ type: "text.markdown@1", component: MarkdownWidget, label: "Text", usesData: false });
```

### Vite

Component files carry `@jsxRuntime automatic @jsxImportSource react` pragmas, so they compile with the automatic JSX runtime even
where a bundler transforms `node_modules` with the classic one (Storybook, Vite without `include`).

## Develop

```bash
npm install
npm run check          # types, tests, generated files up to date
npm run storybook      # component gallery on :6007 (Theme toolbar: light / dark)
```

Generated files (commit them): `schema/*.json` (`npm run schema`), `src/styles/tokens.json`
(`npm run tokens`), `docs/components.md` (`npm run docs`). `npm run check` fails when one is stale.

## Versions

The package is tagged `vMAJOR.MINOR.PATCH`. `dagr-chart-spec` documents carry their own `version`
(`1.x.y`; new kinds and fields are minor). Widget types carry a major in the type (`chart.flow@1`).
