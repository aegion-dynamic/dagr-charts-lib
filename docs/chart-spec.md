# DAGR Chart Library — `dagr-chart-spec` v1.1

A versioned JSON interchange format for describing charts (and the tables and dashboards they live in) independently of any rendering library. Backends, agents and other services emit documents in this format; the frontend renders them with **Recharts 3.7** today, and other engines (ECharts, Vega-Lite, Observable Plot) later through adapters.

**Status:** spec complete. Step 1 of the migration plan (§12) is implemented in `src/spec/`: Zod schema, derived types, `parseSpec`/`validateSpec`, `format`, `resolveColor`, themes, the exported JSON Schema and the examples. `DagrChart` (`@dagr/charts-lib/components`) renders `process`, `events`, `funnel` and `table` documents through the widget components (see [mapping.md](mapping.md)); `cartesian`, `polar`, `hierarchy`, `flow` and `DagrDashboard` are not rendered yet.

**v1.1** adds two kinds, `process` (§5.8) and `events` (§5.9). Both are additive (§11.2): v1.0 documents are unchanged. Their behaviour follows the working widgets in dagr-template, `chart.flow@1` and `table.events@1`.

---

## 0. Changelog from the previous draft

| Change | Why |
| :--- | :--- |
| Collapsed `line`, `bar`, `barClustered`, `barStacked`, `composed`, `area`, `areaStacked`, `scatter` into one **`cartesian`** kind with a uniform `series[]` list | Those were Recharts roots, not chart semantics; a renderer had to special-case every one |
| Replaced `xAxis` / `yAxis` / `categoryAxis` / `valueAxis` / `yAxes[]` with one **`axes[]`** array | Three spellings for one concept |
| Series `id` defaults to `dataKey`; `seriesMeta` is keyed by **series `id`** only | The draft mixed `id` and `dataKey` as keys |
| New **format DSL** (`percent`, `bps`, `currency`, `date`, `signed`, `scale`, `nullText`) | Pages hand-roll `v/1000 + "k"`, `+0.32%`, `toLocaleString()` today |
| New **semantic color model** (palette slot, token, per-row field, sign rule, scale) | Pages compute per-row red/green colors by hand; themes could not retheme |
| Added `caption`, `legend.position`, `tooltip.groupBy`, `references[]` on every cartesian chart, `annotations[]` | Things the pages already render but the draft could not express |
| Added `table` and `dashboard` kinds | `DataTable` is used by 7 of 13 pages; a page is one document |
| Added `interactions` and a renderer event contract | `SelectionDrillDownBarChart` exists for drill-down but the draft had no semantics for it |
| Added JSON Schema + Zod + examples + conformance list | Nothing was machine-checkable |
| Dropped `chartType: "dagr-chart-spec/1.0.0#line"` | `version` + `kind` already route |

---

## 1. Scope and principles

1. **Rows in, pictures out.** `data` is always a JSON array of flat records for cartesian/polar/table kinds. Domain payloads (`backend/load_files/*.json`, documented in `CHART_DATA_DICTIONARY.md`) are transformed into rows **before** a spec is built. The spec is a presentation layer, not a replacement for domain schemas.
2. **Nothing executable crosses the wire.** No functions, no React nodes. Formatting, colouring and layout are declarative. Anything that needs code goes in `extensions.<adapter>` and is honoured only by that adapter.
3. **Library-neutral vocabulary.** Scale names are `band | linear | log | sqrt | time | point`, not Recharts' `category | number`. Mark names are `bar | line | area | scatter`, not component names. The Recharts root component is **derived** from the series list (§6).
4. **Semantic over literal where it matters.** Colours can be literal hex, but the preferred forms are palette slots and tokens so a theme can restyle every chart.
5. **Everything the current pages render must be expressible.** The 13 page components in `app/` are the acceptance test for this spec (§10 has one example per component).
6. **Strict parse, lenient render.** Unknown `kind`, `mark`, `scale`, `format.type` → parse error. Unknown optional fields → warning and ignore. Adapters publish a conformance table (§11.3) of fields they accept but ignore.

---

## 2. Component inventory (dagr-charts app, when this spec was written)

The Recharts components of the dagr-charts app that the spec was designed to replace. The widget components in this package are listed in [components.md](components.md).

| React component | Recharts primitives | Pages using it | Spec equivalent |
| :--- | :--- | ---: | :--- |
| `ui/chart.tsx` (`ChartContainer`, `ChartTooltipContent`, `ChartLegendContent`, `ChartConfig`) | `ResponsiveContainer`, `Tooltip`, `Legend` | all | Shared renderer shell; `seriesMeta` → `ChartConfig` |
| `LineChart.tsx` | `LineChart`, `Line` | 1 | `cartesian`, all series `mark: line` |
| `ModularLineChart.tsx` | same | 0 | duplicate of `LineChart`; delete after migration |
| `MultiLineChart.tsx` | `LineChart`, fixed 5 lines + gradients | 1 | `cartesian`, five `line` series, `legend.position: right` |
| `VerticalBarChart.tsx` | `BarChart`, `Cell`, `LabelList` | 3 | `cartesian`, one `bar`, `color: {field}` |
| `HorizontalBarChart.tsx` | `BarChart layout="vertical"` | 6 | `cartesian`, `layout.orientation: horizontal`, `tooltip.groupBy`, `caption` |
| `GroupWeightBarChart.tsx` | same | 0 | as above; delete after migration |
| `ClusteredBarChart.tsx` | `BarChart`, `Bar`×n | 2 | `cartesian`, n `bar` series, no `stack` |
| `SelectionDrillDownBarChart.tsx` | `BarChart layout="vertical"` | 2 | as `HorizontalBarChart` + `interactions.select` |
| `ComposedChart.tsx` | `ComposedChart`, 4 stacked `Bar` + `Line` | 2 | `cartesian`, 4 `bar` (same `stack`) + 1 `line`; **keys hard-coded today** |
| `ScatterPlot.tsx` | `ScatterChart`, `Scatter`, `ReferenceLine`×2 | 3 | `cartesian`, `scatter` series, two `references` at 0 |
| `DataTable.tsx` | — | 7 | `table` |

**Recharts 3.7 export surface** (for adapter authors): roots `LineChart AreaChart BarChart ComposedChart ScatterChart PieChart RadarChart RadialBarChart Treemap Sankey SunburstChart FunnelChart`; cartesian children `XAxis YAxis ZAxis CartesianGrid Tooltip Legend Brush ReferenceLine ReferenceDot ReferenceArea Line Area Bar Scatter ErrorBar Funnel BarStack`; polar `Pie Cell Radar RadialBar PolarGrid PolarAngleAxis PolarRadiusAxis`; utilities `ResponsiveContainer Label LabelList Layer Surface Customized ZIndexLayer`. Hooks (`useActiveTooltipLabel`, `usePlotArea`, …) are application code, outside the spec.

---

## 3. Envelope

Every document, whatever its `kind`, has this root:

```json
{
  "$schema": "https://dagr.dev/schemas/chart-spec/1.0.json",
  "version": "1.0.0",
  "id": "asset-exposure-active-weight",
  "kind": "cartesian",
  "title": "Active weight by asset",
  "subtitle": "MTD, as of 2025-10-31",
  "caption": "Average active weight: +0.42%",
  "themeRef": "default",
  "layout": { "height": 300 },
  "data": [],
  "extensions": {}
}
```

| Field | Type | Required | Notes |
| :--- | :--- | :---: | :--- |
| `version` | semver string | yes | Renderer accepts `^1`. |
| `id` | string | no | Stable id; used as `chartId` in events and `syncId` default. |
| `kind` | `cartesian \| polar \| hierarchy \| flow \| funnel \| table \| process \| events \| dashboard` | yes | Discriminator; the rest of the shape depends on it (§5). |
| `title`, `subtitle` | string | no | Rendered above the chart by the shell. |
| `caption` | string | no | Rendered below the chart. Replaces `averageLabel` / `description` / footer text in today's components. |
| `themeRef` | string | no | Resolves palettes and tokens (§4.3). Default `"default"`. |
| `layout` | object | no | §4.9 |
| `data` | array \| object | per kind | Rows for cartesian/polar/funnel/table/process/events; tree or graph for hierarchy/flow (§5). |
| `extensions` | object | no | Namespaced per adapter, e.g. `extensions.recharts`. Passthrough only. |

---

## 4. Shared building blocks

### 4.1 Data rows

```json
"data": [
  { "month": "2025-01", "allocation": 0.12, "selection": -0.03, "attributionModelBase": 0.4 },
  { "name": "Momentum", "value": 0.41, "category": "Style" }
]
```

- Keys are arbitrary strings; everything else references them by name (`dataKey`, `field`).
- Values are JSON scalars. Dates are ISO-8601 strings; an axis with `scale: "time"` parses them.
- `null` is a missing value, never `0`. `connectNulls` on a series controls line gaps.
- Row order is the category order unless an axis sets `sort`.

### 4.2 Format DSL

Used by axes (`tick.format`), tooltips, data labels, table columns and references. No functions.

```json
{
  "type": "percent",
  "basis": "fraction",
  "decimals": 2,
  "signed": true,
  "grouping": true,
  "scale": 1,
  "prefix": "",
  "suffix": "",
  "currency": "USD",
  "dateFormat": "MMM yyyy",
  "nullText": "—"
}
```

| Field | Values | Default | Meaning |
| :--- | :--- | :--- | :--- |
| `type` | `number \| integer \| percent \| bps \| currency \| date \| string` | `number` | Base formatter |
| `basis` | `fraction \| points` | `points` | How the input is expressed. `percent`: `fraction` means `0.32 → "32%"`, `points` means `0.32 → "0.32%"`. `bps`: `fraction` means `0.0032 → "32 bps"`, `points` (percent points) means `0.32 → "32 bps"`. |
| `decimals` | int | 2 (number/percent), 0 (integer/bps) | Fixed fraction digits |
| `signed` | bool | false | Always print `+` on positive values |
| `grouping` | bool | true | Thousands separators |
| `scale` | number | 1 | Multiply before formatting (`0.001` + `suffix: "k"` for the market-value axis) |
| `prefix`, `suffix` | string | `""` | Literal text around the value |
| `currency` | ISO 4217 | — | Required when `type: currency` |
| `dateFormat` | tokens `yyyy yy MMMM MMM MM M dd d EEEE EEE HH H mm ss`, `'literal'` | `yyyy-MM-dd` | For `type: date`. Dates are parsed and printed in **UTC**; `"2025-01"` and `"2025-01-31"` are calendar dates and never shift with the viewer's timezone. |
| `nullText` | string | `"—"` | Display for `null`, `undefined`, `""` and `NaN` |
| `locale` | BCP-47 | `en-US` | Separators and month/day names. A fixed default (not the browser's) keeps server and client renders identical. |

Non-numeric strings passed to a numeric format are returned unchanged (a category label never becomes `NaN`). Values that round to zero never print as `-0.00`.

Examples: `{ "type": "percent", "signed": true }` → `+0.32%`; `{ "type": "number", "scale": 0.001, "decimals": 0, "suffix": "k" }` → `287k`; `{ "type": "date", "dateFormat": "d MMM" }` → `3 Jan`.

### 4.3 Colour model

A **`Color`** is any of:

```json
"#ED7D31"                                            // literal CSS colour
{ "palette": 2 }                                     // n-th categorical slot of the theme (0-based)
{ "token": "positive" }                              // theme semantic token
{ "field": "color" }                                 // read from each row (today's per-row `color` column)
{ "rule": "sign", "positive": { "token": "positive" }, "negative": { "token": "negative" }, "zero": { "token": "muted" } }
{ "scale": "sequential", "field": "weight", "domain": [0, 1], "range": ["#eff6ff", "#1d4ed8"] }
{ "scale": "diverging", "field": "active", "domain": [-1, 0, 1] }
{ "gradient": { "from": "#4472C4", "to": "#4472C400", "direction": "vertical" } }
```

Rules:

- `palette`, `token`, literal → one colour for the whole series.
- `field`, `rule`, `scale` → one colour per row (Recharts `<Cell>`; pie slices; treemap nodes).
- `gradient` → the adapter emits `<defs><linearGradient id=…>` and sets `fill: url(#id)`. `direction` is `vertical | horizontal`.
- Object colour forms are **closed**: an unexpected key inside a colour is an error, not a warning. Otherwise a broken `{ scale, field, domain }` could quietly parse as a plain `{ field }`.
- `rule: "sign"`: `positive` / `negative` / `zero` must be flat colours (literal, palette, token). `zero` defaults to `positive`; a `null` value gets the `muted` token.
- `scale`: `domain` must be strictly increasing; `diverging` needs exactly 3 stops; `range`, when given, has one colour per stop. Without `range` the theme's `scales.sequential` / `scales.diverging` is used. Interpolation is in RGB for hex colours; non-hex stops snap to the nearest stop.
- `field`: if the row has no string at that key, the series' palette slot is used.
- A theme (`themeRef`) must define: `palette[]` (≥ 8 slots), tokens `positive negative neutral muted portfolio benchmark active grid axis text`, and `scales.sequential` / `scales.diverging` (3 colours each). Unknown `themeRef` falls back to `default`; unknown tokens resolve to `muted`.
- Resolution order for a series: `series.color` → `seriesMeta[id].color` → `palette[index of series]`.

Default theme (`default`), aligned with the hex values already used in the pages:

| Slot/token | Value |
| :--- | :--- |
| `palette[0..7]` | `#4472C4 #ED7D31 #A5A5A5 #FFC000 #5B9BD5 #70AD47 #2C7A7B #718096` |
| `portfolio` / `benchmark` / `active` | `#2C7A7B` / `#718096` / `#ED7D31` |
| `positive` / `negative` / `neutral` / `muted` | `#16a34a` / `#dc2626` / `#4472C4` / `#94a3b8` |
| `grid` / `axis` / `text` | `#e5e7eb` / `#9ca3af` / `#374151` |

### 4.4 Axes

```json
"axes": [
  { "id": "x",  "position": "bottom", "scale": "band",   "dataKey": "month", "label": "Period",
    "tick": { "format": { "type": "date", "dateFormat": "MMM yy" }, "angle": -45, "interval": 0 } },
  { "id": "y",  "position": "left",   "scale": "linear", "label": "% return",
    "domain": [-1, 4], "tick": { "format": { "type": "percent" } , "count": 6 } },
  { "id": "y2", "position": "right",  "scale": "linear", "label": "AUM",
    "tick": { "format": { "type": "number", "scale": 0.000001, "suffix": "m" } } }
]
```

| Field | Values | Notes |
| :--- | :--- | :--- |
| `id` | string | Referenced by `series[].x` / `series[].y`. Conventional ids: `x`, `y`, `y2`, `x2`. |
| `position` | `bottom \| top \| left \| right` | Screen position. In `layout.orientation: horizontal` the renderer swaps band/linear roles but **positions stay as written**. |
| `scale` | `band \| point \| linear \| log \| sqrt \| time` | `band`/`point` → Recharts `type="category"`; others → `type="number"` (+ `scale`). |
| `dataKey` | string | Required for `band`/`point`/`time` and for `scatter` axes; omitted on a value axis shared by many series. |
| `label` | string | Axis title. |
| `domain` | `[min, max]`, each `number \| "auto" \| "dataMin" \| "dataMax" \| "dataMin - 20" \| "dataMax + 5"` | Default `["auto","auto"]`. Recharts string helpers pass through. |
| `nice` | bool | Default true. Round domain to nice ticks. |
| `reversed` | bool | |
| `hide` | bool | Keep for layout/scale, don't draw. |
| `allowDecimals` | bool | Default true. |
| `unit` | string | Appended by Recharts to ticks; prefer `tick.format.suffix`. |
| `sort` | `asc \| desc \| none` | Band axis only: sorts categories by the first series' value. |
| `tick.format` | Format (§4.2) | |
| `tick.count` | int | Desired tick count (`tickCount`). |
| `tick.values` | array | Explicit ticks (`ticks`). |
| `tick.interval` | `int \| "preserveStart" \| "preserveEnd" \| "preserveStartEnd" \| "auto"` | Band axis label thinning. |
| `tick.angle` | number | Degrees; long category names. |
| `tick.show` | bool | Default true. |
| `line.show`, `line.color` | | Axis line. |

Every cartesian spec must have **exactly one** axis with `scale: band|point|time` per orientation that series use, or be a pure scatter spec (two `linear` axes with `dataKey`).

### 4.5 Series

Uniform across all cartesian marks:

```json
{
  "id": "allocation",
  "mark": "bar",
  "dataKey": "allocation",
  "x": "x",
  "y": "y",
  "label": "Allocation",
  "color": { "palette": 1 },
  "stack": "attrib",
  "format": { "type": "percent" },
  "hidden": false,
  "zIndex": 10,
  "legend": true,
  "tooltip": true
}
```

| Field | Marks | Notes |
| :--- | :--- | :--- |
| `id` | all | Defaults to `dataKey`. Must be unique. Key into `seriesMeta` and events. |
| `mark` | — | `bar \| line \| area \| scatter \| errorBar` |
| `dataKey` | all | Row key for the value. For `scatter`, the y-value key (x comes from the x axis `dataKey`). |
| `x`, `y` | all | Axis ids. Default `"x"` / `"y"`. |
| `label` | all | Legend/tooltip name. Overrides `seriesMeta[id].label`. |
| `color` | all | Colour (§4.3). Overrides `seriesMeta[id].color`. |
| `stack` | bar, area | Stack group id. Same id → stacked; absent → clustered. |
| `format` | all | Tooltip/label format override. |
| `hidden` | all | Legend toggle initial state. |
| `zIndex` | all | Draw order; default by mark (`area 0 < bar 10 < line 20 < scatter 30`). |
| `legend`, `tooltip` | all | Include in legend / tooltip. Default true. |
| **bar** | | |
| `radius` | bar | `[tl, tr, br, bl]` px |
| `size` | bar | `barSize` px; default auto |
| `minPointSize` | bar | px; makes tiny values visible |
| `labels` | bar | `{ "show": true, "position": "top\|center\|inside\|outside\|insideStart\|insideEnd", "format": {...} }` → `LabelList` |
| `background` | bar | `{ "color": … }` behind each bar |
| **line / area** | | |
| `curve` | line, area | `linear \| monotone \| monotoneX \| monotoneY \| natural \| step \| stepBefore \| stepAfter \| basis \| basisOpen \| basisClosed \| bump \| bumpX \| bumpY \| linearClosed` |
| `strokeWidth` | line, area | px; default 2 |
| `strokeDash` | line, area | SVG dasharray string |
| `dot` | line | `false \| { "r": 4, "color": … }`; default `false` |
| `activeDot` | line | same shape; default `{ "r": 6 }` |
| `connectNulls` | line, area | default false |
| `fill`, `fillOpacity` | area | Default `color` at 0.25 |
| `baseValue` | area | `number \| "dataMin" \| "dataMax"` |
| `labels` | line, area | as bar |
| **scatter** | | |
| `z` | scatter | `{ "dataKey": "mv", "range": [40, 400], "label": "Market value" }` → `ZAxis` |
| `shape` | scatter | `circle \| square \| triangle \| diamond \| cross \| star` |
| `nameKey` | scatter | Row key for the tooltip header (today: `name`) |
| `line` | scatter | `false \| { "curve": "linear" }` connect points |
| **errorBar** | | |
| `direction` | errorBar | `x \| y` |
| `of` | errorBar | Series id this error bar attaches to |
| `width`, `strokeWidth` | errorBar | |

`stack` options live on the spec, not the series:

```json
"stack": { "offset": "none | expand | sign | silhouette | wiggle", "order": "none | ascending | descending" }
```

`sign` is the default when any stacked series can be negative (attribution bars go both ways).

### 4.6 `seriesMeta`

Defaults keyed by **series `id`**. Maps 1:1 to `ChartConfig` in `ui/chart.tsx`.

```json
"seriesMeta": {
  "allocation": { "label": "Allocation", "color": { "palette": 1 }, "format": { "type": "percent" } },
  "selection":  { "label": "Selection",  "color": { "palette": 2 } }
}
```

### 4.7 References and annotations

Available on every `cartesian` spec. Today `ScatterPlot` hard-codes two zero lines; `references` makes that explicit.

```json
"references": [
  { "mark": "line", "axis": "y", "value": 0, "color": { "token": "axis" }, "label": "0", "labelPosition": "right" },
  { "mark": "line", "axis": "x", "value": 0 },
  { "mark": "band", "axis": "y", "from": -0.5, "to": 0.5, "color": { "token": "muted" }, "opacity": 0.15, "label": "Tolerance" },
  { "mark": "area", "x": ["2025-03", "2025-05"], "y": [0, 1], "color": "#3b82f6", "opacity": 0.1 },
  { "mark": "dot",  "x": "2025-04", "y": 0.8, "r": 5, "color": { "token": "negative" }, "label": "Rebalance" }
]
```

| `mark` | Fields | Recharts |
| :--- | :--- | :--- |
| `line` | `axis`, `value`, `strokeDash`, `label`, `labelPosition` | `ReferenceLine` |
| `band` | `axis`, `from`, `to` | `ReferenceArea` spanning full other axis |
| `area` | `x: [a,b]`, `y: [a,b]`, `xAxis?`, `yAxis?` | `ReferenceArea` |
| `dot` | `x`, `y`, `r`, `xAxis?`, `yAxis?` | `ReferenceDot` |

`axis` is an axis **id**; `value`/`from`/`to` are in that axis' units. `area` and `dot` use axes `"x"` / `"y"` unless `xAxis` / `yAxis` name others; `annotations[].at` takes the same optional `xAxis` / `yAxis`.

```json
"annotations": [
  { "text": "Largest drawdown", "at": { "x": "2025-04-11", "y": -3.1 }, "anchor": "top", "offset": [0, -8] },
  { "text": "Source: internal", "at": { "layout": "bottomRight" } }
]
```

### 4.8 Grid, legend, tooltip, brush, animation

```json
"grid":   { "show": true, "horizontal": true, "vertical": false, "color": { "token": "grid" }, "dash": "3 3" },

"legend": { "show": true, "position": "bottom", "align": "center", "layout": "horizontal",
            "title": "Series by:", "subtitle": "(Column names)", "interactive": true, "iconType": "square" },

"tooltip": { "show": true, "shared": true, "cursor": true,
             "groupBy": "category", "order": "series | valueDesc | valueAsc",
             "includeZero": true, "hideLabel": false, "format": { "type": "percent" },
             "labelFormat": { "type": "date", "dateFormat": "d MMM yyyy" } },

"brush":   { "show": true, "dataKey": "date", "height": 24, "start": 0, "end": 30, "travellerWidth": 8 },

"animation": { "active": true, "duration": 400, "easing": "ease | linear | ease-in | ease-out | ease-in-out" }
```

- `legend.position: right|left` with `title` reproduces the side-legend block in `MultiLineChart` / `ComposedChart`. `interactive` toggles series visibility on click (`hidden` state).
- `tooltip.groupBy` prints `row[groupBy]` as a header line above the series rows (HorizontalBarChart's `category`).
- `tooltip.format` is the fallback; series `format`, then `seriesMeta` `format`, win.
- `brush.dataKey` must be the band/time axis `dataKey`. The brush emits a `range` event (§4.10).

### 4.9 Layout

```json
"layout": {
  "height": 300,
  "minHeight": 200,
  "aspect": null,
  "orientation": "vertical",
  "margin": { "top": 16, "right": 24, "bottom": 24, "left": 48 },
  "barGap": 4,
  "barCategoryGap": "20%",
  "syncId": "attribution-page",
  "syncMethod": "index | value"
}
```

- `orientation: horizontal` → `BarChart layout="vertical"`; the band axis is drawn where its `position` says (usually `left`).
- `syncId` links tooltips/brushes across charts with the same id; defaults to none. A `dashboard` can set it for all items.
- `aspect` (width/height) overrides `height` when set.

### 4.10 Interactions and events

```json
"interactions": {
  "select":    { "enabled": true, "mode": "single | multi", "field": "name", "initial": ["Equity"] },
  "hover":     { "highlightSeries": true, "dimOthers": true },
  "legend":    { "toggle": true },
  "brush":     { "emit": true },
  "drilldown": { "paramKey": "group_name", "target": "group-detail" }
}
```

The renderer takes one callback, `onEvent(e)`, with:

```ts
type DagrChartEvent =
  | { type: "select";    chartId: string; selected: Array<{ rowIndex: number; row: Row; seriesId?: string }> }
  | { type: "hover";     chartId: string; rowIndex: number | null; seriesId?: string }
  | { type: "legend";    chartId: string; seriesId: string; hidden: boolean }
  | { type: "range";     chartId: string; start: number; end: number; startValue: unknown; endValue: unknown }
  | { type: "drilldown"; chartId: string; params: Record<string, unknown>; target?: string };
```

For `process`, selecting a stage emits `select` with every row in that stage; for `events`, selecting an event emits `select` with that row. The spec never says *what happens*; the page does. `select` visual state: selected rows keep full colour, others take `dimOthers` opacity (0.35). `SelectionDrillDownBarChart` becomes a horizontal bar spec with `interactions.select` and `interactions.drilldown`.

---

## 5. Kinds

### 5.1 `cartesian`

Everything with an x/y plane: line, area, bar (vertical/horizontal, clustered/stacked), scatter, bubble, and any mix. Required: `axes`, `series`, `data`. Optional: `seriesMeta`, `references`, `annotations`, `grid`, `legend`, `tooltip`, `brush`, `stack`, `animation`, `interactions`, `layout`.

Root derivation is in §6. Nothing else in the document changes when the mix of marks changes.

### 5.2 `polar`

```json
{
  "kind": "polar",
  "data": [ { "name": "Equity", "value": 55 }, { "name": "FI", "value": 45 } ],
  "polar": { "cx": "50%", "cy": "50%", "innerRadius": "45%", "outerRadius": "80%",
             "startAngle": 90, "endAngle": -270,
             "angleAxis":  { "dataKey": "metric", "scale": "band" },
             "radiusAxis": { "domain": [0, 100], "tick": { "format": { "type": "percent" } } },
             "grid": { "show": true, "type": "polygon | circle" } },
  "series": [
    { "id": "alloc", "mark": "pie", "dataKey": "value", "nameKey": "name",
      "color": { "field": "color" }, "padAngle": 2, "cornerRadius": 4,
      "labels": { "show": true, "position": "outside | inside", "format": { "type": "percent" }, "line": true } }
  ]
}
```

| `mark` | Recharts | Series fields |
| :--- | :--- | :--- |
| `pie` | `Pie` + `Cell` | `dataKey`, `nameKey`, `color` (per-row forms), `padAngle`, `cornerRadius`, `labels`, `innerRadius`/`outerRadius` override, `activeShape` (bool) |
| `radar` | `Radar` | `dataKey`, `label`, `color`, `fillOpacity`, `dot` |
| `radialBar` | `RadialBar` | `dataKey`, `color`, `background`, `cornerRadius`, `labels` |

Mixing `pie` with `radar`/`radialBar` is invalid. `angleAxis`/`radiusAxis` are required for `radar`/`radialBar`, ignored for `pie`. A donut with a centre total uses `annotations: [{ "text": "…", "at": { "layout": "center" } }]`.

### 5.3 `hierarchy`

```json
{
  "kind": "hierarchy",
  "dataMode": "tree",
  "data": { "name": "Portfolio", "children": [ { "name": "Equity", "value": 55, "children": [] } ] },
  "hierarchy": { "mark": "treemap | sunburst", "nameKey": "name", "valueKey": "value", "childrenKey": "children",
                 "maxDepth": 2, "color": { "scale": "sequential", "field": "active", "domain": [-1, 1] },
                 "labels": { "show": true, "format": { "type": "percent" } }, "aspectRatio": 1.6 }
}
```

### 5.4 `flow`

```json
{
  "kind": "flow",
  "dataMode": "graph",
  "data": { "nodes": [ { "id": "n0", "name": "Portfolio" } ], "links": [ { "source": "n0", "target": "n1", "value": 12 } ] },
  "flow": { "mark": "sankey", "nodeWidth": 12, "nodePadding": 24, "align": "justify | left | right",
            "nodeColor": { "palette": 0 }, "linkColor": { "token": "muted" }, "linkOpacity": 0.4,
            "labels": { "show": true, "format": { "type": "number" } } }
}
```

### 5.5 `funnel`

Rows in stage order, single value key: `{ "kind": "funnel", "data": [...], "funnel": { "dataKey": "value", "nameKey": "stage", "color": { "field": "color" }, "labels": {...} } }`.

### 5.6 `table`

Makes `DataTable` spec-driven so a page can be one document.

```json
{
  "kind": "table",
  "title": "Attribution by group",
  "data": [ { "group_name": "Equity", "active_weight": 0.021, "attribution_total": 0.0041 } ],
  "table": {
    "rowKey": "group_name",
    "columns": [
      { "key": "group_name",        "label": "Group",       "align": "left",  "width": 180, "sticky": true },
      { "key": "active_weight",     "label": "Active wt",   "align": "right", "format": { "type": "percent", "basis": "fraction", "signed": true },
        "color": { "rule": "sign" } },
      { "key": "attribution_total", "label": "Attribution", "align": "right", "format": { "type": "bps", "basis": "fraction" },
        "bar": { "show": true, "domain": [-50, 50] } }
    ],
    "sort": { "key": "attribution_total", "dir": "desc" },
    "sortable": true,
    "density": "compact | normal",
    "stripe": true,
    "totals": { "show": true, "label": "Total", "columns": { "active_weight": "sum", "attribution_total": "sum" } },
    "pageSize": 50,
    "emptyText": "No rows"
  },
  "interactions": { "select": { "enabled": true, "mode": "single", "field": "group_name" } }
}
```

Column `color` colours the cell text; column `bar` draws an inline bar behind the value (common in attribution tables). `totals.columns` values: `sum | mean | none`.

### 5.7 `dashboard`

```json
{
  "kind": "dashboard",
  "version": "1.0.0",
  "id": "group-attribution-trend",
  "title": "Group Attribution Trend",
  "grid": { "columns": 12, "gap": 24 },
  "layout": { "syncId": "gat" },
  "params": { "as_of_date": "2025-10-31", "period": "MTD", "group": null },
  "items": [
    { "id": "total",    "col": 6, "row": 1, "chart": { "kind": "cartesian", "…": "…" } },
    { "id": "composed", "col": 6, "row": 1, "chart": { "kind": "cartesian", "…": "…" } },
    { "id": "monthly",  "col": 6, "row": 2, "chart": { "kind": "cartesian", "…": "…" } },
    { "id": "drill",    "col": 6, "row": 2,
      "src": "/api/charts/group-selection-drilldown?group={params.group}&as_of_date={params.as_of_date}",
      "bind": { "params.group": { "from": "total", "event": "select", "path": "selected[0].row.name" } } }
  ]
}
```

- `items[].col` is a span (1–`grid.columns`); `row` groups items on one row; `colStart` optional. `colStart - 1 + col` must not exceed `grid.columns` (default 12).
- Each item has **exactly one** of `chart` (an inline chart document of any kind except `dashboard`; its `version` may be omitted) or `src` (a URL returning one). `{params.name}` placeholders in `src` must name declared `params`.
- `bind` keys are `params.<name>` for a declared param; `from` is another item's id; `event` is one of `select | hover | legend | range | drilldown`; `path` reads from the event payload (§4.10). `src` URLs are re-fetched when a referenced param changes. This is the entire drill-down story and it needs no page code.
- `layout.syncId` is applied to every cartesian item that doesn't set its own.
- `src` URLs get their `{params.*}` placeholders filled from `params`; the renderer does not append other params.

### 5.8 `process`

A process drawn as a state machine, with the number of items sitting in each stage. `data` is a plain list of items, one row each (articles, orders, tickets); each row lands in the bin of its stage. Use `flow` (Sankey) for volumes moving between nodes; use `process` for *where things are now*.

```json
{
  "kind": "process",
  "data": [ { "title": "Port expansion update", "stage": "Edit", "who": "S. Menon · 3d in stage" } ],
  "process": {
    "stageKey": "stage", "itemKey": "title", "detailKey": "who",
    "stages": [ "Draft", "Edit", "Legal review", "Scheduled",
                { "id": "Published", "tone": "good" }, { "id": "Rejected", "column": 4, "tone": "critical" } ],
    "transitions": [ { "from": "Draft", "to": "Edit" }, { "from": "Legal review", "to": "Edit", "label": "changes" } ],
    "maxItems": 25, "showShare": true, "unmapped": "note"
  },
  "interactions": { "select": { "enabled": true, "field": "stage" } }
}
```

| Field | Required | Notes |
| :--- | :---: | :--- |
| `stageKey` | yes | Row key holding the item's stage id. |
| `itemKey` | no | Item name in the hover list. Default `Item <n>` (1-based row number). |
| `detailKey` | no | Second line under the item name (owner, age, …). |
| `stages` | no | Stage ids (strings) or `{ id, label?, column?, tone?, color? }`. Fixes order; declared stages with no rows show `0`. Without it, stages are the distinct `stageKey` values in order of first appearance, one per column. |
| `stages[].column` | no | 0-based column. Default: previous stage's column + 1. Stages sharing a column stack top to bottom (parallel or terminal states). |
| `stages[].tone` | no | `neutral \| good \| warning \| critical`. Non-neutral tones are drawn with a status icon *and* colour, never colour alone. `color` overrides the accent colour (flat colours only). |
| `transitions` | no | `{ from, to, label? }`, naming declared stages. Default: every stage in a column leads to every stage in the next occupied column. |
| `maxItems` | no | Items listed per stage on hover, then "+N more". Default `25`. |
| `showShare` | no | Print each stage's share of all items. Default `true`. |
| `unmapped` | no | Rows whose stage is not in `stages`: `note` (default) lists them under the chart with counts; `hide` drops them. |

Rendering:
- Stages are boxes on a grid (`column` across, stacking order down; shorter columns are centred). Each shows its label, item count and share.
- A transition to the next column is an S-curve between facing sides. A transition that skips columns arcs **over** the top; a transition back (rework, re-open) or within a column arcs **under**, dashed. Each further arc takes the next lane out so arcs never overlap.
- Hovering or keyboard-focusing a stage lists its items (`itemKey`, `detailKey`); an empty stage says so.
- Nodes keep a minimum width; past it the chart scrolls sideways rather than squashing.
- Table fallback: one row per stage with its count and the item names.

### 5.9 `events`

An event or log list: one row per event with its severity, timestamp and log line.

```json
{
  "kind": "events",
  "data": [ { "ts": "2026-12-03T14:00:00Z", "severity": "ERROR", "service": "adapter.sap", "line": "RFC_READ_TABLE timed out" } ],
  "events": {
    "timeKey": "ts", "severityKey": "severity", "messageKey": "line", "sourceKey": "service",
    "severityMap": { "P0": "critical" },
    "order": "desc", "pageSize": 50, "search": true, "levelFilter": true, "wrap": false
  }
}
```

| Field | Required | Notes |
| :--- | :---: | :--- |
| `timeKey` | yes | ISO-8601 string, epoch seconds or epoch ms. A zone-less `YYYY-MM-DD HH:MM:SS` is read as UTC. |
| `severityKey` | yes | Raw severity; read into a level as below. |
| `messageKey` | yes | The log line. Shown in a monospace face, one line until expanded. |
| `sourceKey` | no | Extra column (host, service, asset); searched with the message. |
| `severityMap` | no | Raw value → level, matched case-insensitively; wins over the built-in reading. |
| `order` | no | `desc` (default, newest first), `asc`, or `data` (row order). Unreadable times sort last. |
| `timeFormat` | no | A `date` (or `string`) format. Default: `MMM d, HH:mm:ss` in UTC, with the year when it is not the current one. |
| `pageSize` | no | Rows shown before "Show more". Default `50`. |
| `search` | no | Text search over message and source. Default `true`. |
| `levelFilter` | no | One chip per level with its count; selecting chips shows only those levels. Default `true`. |
| `wrap` | no | Wrap every line instead of one line each. Default `false`. |
| `emptyText` | no | Shown when there are no rows. |

Levels, most severe first: `critical`, `error`, `warning`, `info`, `debug`. Every renderer reads severities the same way:

| Level | Raw values (case-insensitive; spaces, `_` and `-` ignored) | Syslog |
| :--- | :--- | :--- |
| `critical` | critical, crit, fatal, emergency, emerg, alert, panic, blocker, p1, sev1 | 0, 1, 2 |
| `error` | error, err, failure, failed, high, major, severe, p2, sev2 | 3 |
| `warning` | warning, warn, medium, moderate, minor, p3, sev3 | 4 |
| `info` | info, information, informational, notice, low, ok, success, p4, sev4 | 5, 6 |
| `debug` | debug, trace, verbose, fine | 7 |

Anything else, and empty values, read as `info`. If no whole-value match is found, the first word is tried (`"error: disk full"` → `error`). Each level is drawn with an icon and its word, never colour alone.

---

## 6. Deriving the Recharts root (`cartesian`)

| Series marks present | Root | Notes |
| :--- | :--- | :--- |
| only `line` | `LineChart` | |
| only `area` | `AreaChart` | |
| only `bar` | `BarChart` | `layout="vertical"` if `layout.orientation: horizontal` |
| only `scatter` (+ `errorBar`) | `ScatterChart` | both axes `linear` with `dataKey` |
| any mix | `ComposedChart` | `ComposedChart` supports `layout="vertical"` too |

Children are emitted in this fixed order: `defs` (gradients) → `CartesianGrid` → axes (`XAxis`/`YAxis`/`ZAxis`, one per `axes[]` entry, with `xAxisId`/`yAxisId` = `axes[].id`) → `references` (`band`/`area` first, then `line`, then `dot`) → series sorted by `zIndex` then declaration order → `annotations` → `Tooltip` → `Legend` → `Brush`.

`layout.orientation: horizontal` mapping: the axis with `scale: band|point` is rendered as `YAxis type="category"`, the linear axis as `XAxis type="number"`, regardless of ids. Bars stack along the band axis as before.

---

## 7. Field → Recharts prop mapping

| Spec | Recharts |
| :--- | :--- |
| `axes[].scale: band\|point` | `type="category"` (`point` → `padding={{left:0,right:0}}` + `scale="point"`) |
| `axes[].scale: linear\|log\|sqrt` | `type="number" scale="linear|log|sqrt"` |
| `axes[].scale: time` | `type="number" scale="time"` + rows' ISO strings parsed to epoch ms by the adapter; `tick.format.type` defaults to `date` |
| `axes[].id` | `xAxisId` / `yAxisId` on axis and on each series |
| `axes[].position` | `orientation` (Y) / `orientation` (X: `top\|bottom`) |
| `axes[].domain`, `nice`, `reversed`, `hide`, `allowDecimals`, `unit` | same-named props (`nice` → `allowDataOverflow={false}` + `tickCount`) |
| `axes[].tick.format` | `tickFormatter={format(fmt)}` |
| `axes[].tick.count\|values\|interval\|angle` | `tickCount`, `ticks`, `interval`, `tick={{ angle, textAnchor: "end" }}` |
| `axes[].label` | `label={{ value, position: "insideLeft"\|"insideBottom", angle }}` |
| `series[].mark: bar` | `<Bar dataKey stackId={stack} radius barSize={size} minPointSize fill>`; per-row colour → `<Cell fill>` children; `labels` → `<LabelList>` |
| `series[].mark: line` | `<Line type={curve} stroke strokeWidth strokeDasharray dot activeDot connectNulls>` |
| `series[].mark: area` | `<Area type stackId fill fillOpacity stroke baseValue>` |
| `series[].mark: scatter` | `<Scatter name={label} data? fill shape line>` + `<ZAxis dataKey range>` when `z` |
| `series[].mark: errorBar` | `<ErrorBar dataKey direction width strokeWidth>` as child of series `of` |
| `series[].zIndex` | declaration order after sort (Recharts 3 `zIndex` prop when available on the primitive) |
| `stack.offset` | `stackOffset` on the root |
| `color.gradient` | `<defs>` + `fill="url(#…)"` |
| `references[]` | `ReferenceLine` / `ReferenceArea` / `ReferenceDot` with matching `xAxisId`/`yAxisId` |
| `annotations[].at.{x,y}` | `ReferenceDot` with `label` and `r={0}` |
| `annotations[].at.layout` | absolutely positioned div in the shell |
| `grid.*` | `CartesianGrid stroke strokeDasharray horizontal vertical` |
| `legend.*` | `Legend verticalAlign align layout iconType` + `ChartLegendContent`; `position: right` → `layout="vertical" align="right" verticalAlign="middle"` + title block |
| `tooltip.*` | `Tooltip shared cursor` + `ChartTooltipContent` with `formatter` built from format DSL; `groupBy` → `labelFormatter` reading `payload[0].payload[groupBy]` |
| `brush.*` | `Brush dataKey height startIndex endIndex travellerWidth onChange` |
| `animation.*` | `isAnimationActive animationDuration animationEasing` on every series |
| `layout.*` | `ResponsiveContainer height aspect`, root `margin barGap barCategoryGap syncId syncMethod layout` |
| `interactions.select` | `onClick` on root/`Bar`/`Scatter` → `select` event; dim via `<Cell fillOpacity>` |
| `interactions.hover` | `onMouseEnter`/`Leave` on series; `activeIndex` highlighting |
| `seriesMeta` | `ChartConfig` passed to `ChartContainer` |

Adapter-only escape hatch: `extensions.recharts = { root?: {...}, axes?: { [id]: {...} }, series?: { [id]: {...} }, tooltip?: {...}, legend?: {...} }` — shallow-merged last onto the generated props.

---

## 8. TypeScript types (`src/spec/types.ts`)

**Implemented.** `src/spec/schema.ts` (Zod 4) is the single source of truth; `types.ts` derives every type below with `z.infer`, so the schema and types cannot drift. The sketch below is the readable summary; where they differ, `schema.ts` wins. The main type names are `DagrSpec` (a validated top-level document), `ChartSpec` (any kind except `dashboard`), `CartesianSpec`, `ProcessSpec`, `EventsSpec`, `SeverityLevel`, `Series`, `Axis`, `Color`, `Format` and `DagrChartEvent`.

```ts
export type Row = Record<string, string | number | boolean | null>;

export type Format = {
  type?: "number" | "integer" | "percent" | "bps" | "currency" | "date" | "string";
  basis?: "fraction" | "points";
  decimals?: number; signed?: boolean; grouping?: boolean; scale?: number;
  prefix?: string; suffix?: string; currency?: string; dateFormat?: string;
  nullText?: string; locale?: string;
};

export type Color =
  | string
  | { palette: number }
  | { token: string }
  | { field: string }
  | { rule: "sign"; positive: Color; negative: Color; zero?: Color }
  | { scale: "sequential" | "diverging"; field: string; domain: number[]; range?: string[] }
  | { gradient: { from: string; to: string; direction?: "vertical" | "horizontal" } };

export type DomainBound = number | "auto" | "dataMin" | "dataMax" | `dataMin - ${number}` | `dataMax + ${number}`;

export type Axis = {
  id: string;
  position: "bottom" | "top" | "left" | "right";
  scale: "band" | "point" | "linear" | "log" | "sqrt" | "time";
  dataKey?: string; label?: string;
  domain?: [DomainBound, DomainBound]; nice?: boolean; reversed?: boolean; hide?: boolean;
  allowDecimals?: boolean; unit?: string; sort?: "asc" | "desc" | "none";
  tick?: { format?: Format; count?: number; values?: Array<string | number>;
           interval?: number | "preserveStart" | "preserveEnd" | "preserveStartEnd" | "auto";
           angle?: number; show?: boolean };
  line?: { show?: boolean; color?: Color };
};

type SeriesBase = {
  id?: string; dataKey: string; x?: string; y?: string;
  label?: string; color?: Color; format?: Format;
  hidden?: boolean; zIndex?: number; legend?: boolean; tooltip?: boolean;
  labels?: { show: boolean; position?: string; format?: Format };
};
export type Curve = "linear" | "monotone" | "monotoneX" | "monotoneY" | "natural" | "step" | "stepBefore" | "stepAfter"
  | "basis" | "basisOpen" | "basisClosed" | "bump" | "bumpX" | "bumpY" | "linearClosed";

export type Series =
  | (SeriesBase & { mark: "bar"; stack?: string; radius?: [number, number, number, number]; size?: number;
                    minPointSize?: number; background?: { color: Color } })
  | (SeriesBase & { mark: "line"; curve?: Curve; strokeWidth?: number; strokeDash?: string;
                    dot?: false | { r?: number; color?: Color }; activeDot?: false | { r?: number }; connectNulls?: boolean })
  | (SeriesBase & { mark: "area"; stack?: string; curve?: Curve; strokeWidth?: number; fill?: Color; fillOpacity?: number;
                    baseValue?: number | "dataMin" | "dataMax"; connectNulls?: boolean })
  | (SeriesBase & { mark: "scatter"; z?: { dataKey: string; range?: [number, number]; label?: string };
                    shape?: "circle" | "square" | "triangle" | "diamond" | "cross" | "star";
                    nameKey?: string; line?: false | { curve?: Curve } })
  | (SeriesBase & { mark: "errorBar"; of: string; direction: "x" | "y"; width?: number; strokeWidth?: number });

export type Reference =
  | { mark: "line"; axis: string; value: number | string; color?: Color; strokeDash?: string; label?: string; labelPosition?: string }
  | { mark: "band"; axis: string; from: number | string; to: number | string; color?: Color; opacity?: number; label?: string }
  | { mark: "area"; x: [number | string, number | string]; y: [number | string, number | string]; color?: Color; opacity?: number }
  | { mark: "dot"; x: number | string; y: number | string; r?: number; color?: Color; label?: string };

export type Annotation = { text: string; anchor?: string; offset?: [number, number];
  at: { x: number | string; y: number | string } | { layout: "center" | "topLeft" | "topRight" | "bottomLeft" | "bottomRight" } };

export type Interactions = {
  select?: { enabled: boolean; mode?: "single" | "multi"; field?: string; initial?: Array<string | number> };
  hover?: { highlightSeries?: boolean; dimOthers?: boolean };
  legend?: { toggle?: boolean };
  brush?: { emit?: boolean };
  drilldown?: { paramKey: string; target?: string };
};

type Envelope = {
  $schema?: string; version: string; id?: string;
  title?: string; subtitle?: string; caption?: string; themeRef?: string;
  layout?: { height?: number; minHeight?: number; aspect?: number | null; orientation?: "vertical" | "horizontal";
             margin?: Partial<Record<"top" | "right" | "bottom" | "left", number>>;
             barGap?: number; barCategoryGap?: number | string; syncId?: string; syncMethod?: "index" | "value" };
  extensions?: Record<string, unknown>;
};

export type CartesianSpec = Envelope & {
  kind: "cartesian"; data: Row[]; axes: Axis[]; series: Series[];
  seriesMeta?: Record<string, { label?: string; color?: Color; format?: Format }>;
  references?: Reference[]; annotations?: Annotation[];
  grid?: { show?: boolean; horizontal?: boolean; vertical?: boolean; color?: Color; dash?: string };
  legend?: { show?: boolean; position?: "top" | "bottom" | "left" | "right"; align?: "left" | "center" | "right";
             layout?: "horizontal" | "vertical"; title?: string; subtitle?: string; interactive?: boolean; iconType?: string };
  tooltip?: { show?: boolean; shared?: boolean; cursor?: boolean; groupBy?: string; order?: "series" | "valueDesc" | "valueAsc";
              includeZero?: boolean; hideLabel?: boolean; format?: Format; labelFormat?: Format };
  brush?: { show: boolean; dataKey: string; height?: number; start?: number; end?: number; travellerWidth?: number };
  stack?: { offset?: "none" | "expand" | "sign" | "silhouette" | "wiggle"; order?: "none" | "ascending" | "descending" };
  animation?: { active?: boolean; duration?: number; easing?: string };
  interactions?: Interactions;
};

export type PolarSpec     = Envelope & { kind: "polar";     data: Row[]; polar: PolarOptions; series: PolarSeries[]; /* …as §5.2 */ };
export type HierarchySpec = Envelope & { kind: "hierarchy"; dataMode: "tree";  data: TreeNode; hierarchy: HierarchyOptions };
export type FlowSpec      = Envelope & { kind: "flow";      dataMode: "graph"; data: { nodes: Node[]; links: Link[] }; flow: FlowOptions };
export type FunnelSpec    = Envelope & { kind: "funnel";    data: Row[]; funnel: FunnelOptions };
export type TableSpec     = Envelope & { kind: "table";     data: Row[]; table: TableOptions; interactions?: Interactions };
export type DashboardSpec = Envelope & { kind: "dashboard"; grid?: { columns?: number; gap?: number };
  params?: Record<string, unknown>;
  items: Array<{ id: string; col: number; colStart?: number; row?: number;
                 chart?: ChartSpec; src?: string;   // exactly one
                 bind?: Record<string, { from: string; event: EventType; path: string }> }> };

export type DagrSpec = CartesianSpec | PolarSpec | HierarchySpec | FlowSpec | FunnelSpec | TableSpec | DashboardSpec;
```

The same schema is exported as JSON Schema 2020-12 to `schema/dagr-chart-spec.schema.json` (`npm run schema`) for non-TS producers. Shared pieces (`Color`, `Format`, `Axis`, `Series`, each spec kind…) are named `$defs`. The JSON Schema is generated in input mode, so objects stay open (unknown fields pass, matching `parseSpec`'s warn-and-drop rule), and it cannot express the cross-field rules in §11.4. Producers should treat it as a first check, not full validation.

---

## 9. Library API (`src/spec/`, import from `@dagr/charts-lib/spec`)

Implemented:

```ts
validateSpec(json: unknown): { ok: true; spec: DagrSpec; warnings: Issue[] }
                           | { ok: false; errors: Issue[]; warnings: Issue[] }
parseSpec(json: unknown, { onWarning? }): DagrSpec              // throws DagrSpecError { issues, path, message }
format(fmt?: Format): (v: unknown) => string                    // curried, for tickFormatter / formatter props
formatValue(v: unknown, fmt?: Format): string
pickFormat(...fmts): Format | undefined                         // first defined: series → seriesMeta → tooltip
resolveColor(color: Color | undefined, ctx: { theme?; seriesIndex?; row?; value?; gradientId? }): string
isPerRowColor(color), isGradient(color), gradientId(chartId, seriesId)
seriesId(series), seriesAxes(series)                            // id / axis defaults applied
getTheme(ref?), registerTheme(theme), defaultTheme
buildJsonSchema()
```

`Issue` is `{ path: "series[2].color.domain", message }`. Paths use dot/bracket notation; keys that aren't identifiers are quoted (`bind["params.group"]`).

Not built yet (migration step 2):

```tsx
<DagrChart spec={spec} onEvent={handle} className="…" />        // any non-dashboard kind
<DagrDashboard spec={dashboard} fetcher={fetchApiJson} onEvent={handle} />
```

`DagrChart` switches on `kind`, builds `ChartConfig` from `seriesMeta` + series, wraps in `ChartContainer`, and renders title/subtitle/caption around it. Loading and error states are the shell's: `<DagrChart spec={undefined} state="loading" />` shows a skeleton of `layout.height`.

---

## 10. Examples (one per existing page component)

Full files live in `examples/charts/`. Abbreviated here.

**10.1 `DailyPerformance` market value → `LineChart`**

```json
{ "version": "1.0.0", "kind": "cartesian", "id": "daily-mv", "caption": "Year(Date) Month(Date) Day of Month(Date)",
  "layout": { "height": 300 },
  "data": [ { "date": "2025-10-01", "value": 287412 } ],
  "axes": [
    { "id": "x", "position": "bottom", "scale": "band", "dataKey": "date", "tick": { "format": { "type": "date", "dateFormat": "d MMM" }, "interval": "preserveStartEnd" } },
    { "id": "y", "position": "left", "scale": "linear", "label": "Market Value", "domain": [260000, 330000],
      "tick": { "format": { "type": "number", "scale": 0.001, "decimals": 0, "suffix": "k" } } }
  ],
  "series": [ { "id": "mv", "mark": "line", "dataKey": "value", "label": "Selected Market Value", "color": { "palette": 4 }, "strokeWidth": 2,
                "format": { "type": "number", "decimals": 0 } } ],
  "legend": { "show": false } }
```

**10.2 `GroupAttributionTrend` monthly returns → `ClusteredBarChart`**

```json
{ "version": "1.0.0", "kind": "cartesian", "layout": { "height": 200 },
  "data": [ { "month": "Jan", "portfolioReturn": 1.2, "benchmarkReturn": 0.9, "activeReturn": 0.3 } ],
  "axes": [ { "id": "x", "position": "bottom", "scale": "band", "dataKey": "month" },
            { "id": "y", "position": "left", "scale": "linear", "domain": [-2, 5], "tick": { "format": { "type": "percent" } } } ],
  "series": [ { "mark": "bar", "dataKey": "portfolioReturn", "label": "Portfolio Return", "color": { "token": "portfolio" } },
              { "mark": "bar", "dataKey": "benchmarkReturn", "label": "Benchmark Return", "color": { "token": "benchmark" } },
              { "mark": "bar", "dataKey": "activeReturn",    "label": "Active Return",    "color": { "token": "active" } } ],
  "references": [ { "mark": "line", "axis": "y", "value": 0 } ],
  "legend": { "show": true } }
```

**10.3 `VerticalBarChart` with per-row colour and value labels**

```json
{ "version": "1.0.0", "kind": "cartesian", "layout": { "height": 350 },
  "data": [ { "name": "Equity", "value": 2.1, "color": "#4472C4" }, { "name": "FI", "value": -0.4, "color": "#ED7D31" } ],
  "axes": [ { "id": "x", "position": "bottom", "scale": "band", "dataKey": "name", "label": "Group Name" },
            { "id": "y", "position": "left", "scale": "linear", "label": "Attribution - Model Base", "domain": [0, 5] } ],
  "series": [ { "mark": "bar", "dataKey": "value", "color": { "field": "color" }, "radius": [6, 6, 0, 0],
                "labels": { "show": true, "position": "top", "format": { "type": "percent", "decimals": 2 } } } ],
  "legend": { "show": false } }
```

Same chart with semantic colouring instead of a `color` column: `"color": { "rule": "sign", "positive": { "token": "positive" }, "negative": { "token": "negative" } }`.

**10.4 `HorizontalBarChart` / `SelectionDrillDownBarChart`**

```json
{ "version": "1.0.0", "kind": "cartesian", "title": "Active weight", "caption": "Average vs benchmark: +0.42%",
  "layout": { "height": 280, "orientation": "horizontal", "margin": { "left": 96 } },
  "data": [ { "name": "Momentum", "value": 0.41, "category": "Style", "color": "#4472C4" } ],
  "axes": [ { "id": "x", "position": "bottom", "scale": "linear", "domain": [-2, 5], "tick": { "format": { "type": "percent" } } },
            { "id": "y", "position": "left", "scale": "band", "dataKey": "name" } ],
  "series": [ { "mark": "bar", "dataKey": "value", "color": { "field": "color" }, "radius": [0, 4, 4, 0] } ],
  "tooltip": { "groupBy": "category" },
  "interactions": { "select": { "enabled": true, "mode": "single", "field": "name" },
                    "drilldown": { "paramKey": "group_name" } } }
```

**10.5 `ComposedChart` / `MultiLineChart` (stacked attribution bars + model line)**

```json
{ "version": "1.0.0", "kind": "cartesian", "layout": { "height": 200 },
  "data": [ { "month": "2025-01", "allocation": 0.12, "selection": -0.03, "currency": 0.05, "marketTiming": 0.01, "attributionModelBase": 0.4 } ],
  "axes": [ { "id": "x", "position": "bottom", "scale": "band", "dataKey": "month", "label": "Period", "tick": { "format": { "type": "date", "dateFormat": "MMM yy" } } },
            { "id": "y", "position": "left", "scale": "linear", "label": "% return", "domain": [-1, 4], "tick": { "format": { "type": "percent" } } } ],
  "stack": { "offset": "sign" },
  "series": [
    { "id": "allocation",   "mark": "bar",  "dataKey": "allocation",           "stack": "attrib" },
    { "id": "selection",    "mark": "bar",  "dataKey": "selection",            "stack": "attrib" },
    { "id": "currency",     "mark": "bar",  "dataKey": "currency",             "stack": "attrib" },
    { "id": "marketTiming", "mark": "bar",  "dataKey": "marketTiming",         "stack": "attrib", "radius": [8, 8, 0, 0] },
    { "id": "modelBase",    "mark": "line", "dataKey": "attributionModelBase", "curve": "monotone", "strokeWidth": 3, "dot": { "r": 5 } }
  ],
  "seriesMeta": {
    "allocation":   { "label": "Allocation",             "color": { "palette": 1 } },
    "selection":    { "label": "Selection",              "color": { "palette": 2 } },
    "currency":     { "label": "Currency",               "color": { "palette": 3 } },
    "marketTiming": { "label": "Market Timing",          "color": { "palette": 4 } },
    "modelBase":    { "label": "Attribution-Model Base", "color": { "palette": 0 } }
  },
  "legend": { "show": true, "position": "right", "title": "Series by:", "subtitle": "(Column Names)" } }
```

`MultiLineChart` is the same document with every `mark` set to `line` and no `stack`.

**10.6 `ScatterPlot` (risk/return with zero lines)**

```json
{ "version": "1.0.0", "kind": "cartesian", "title": "Active weight vs active return", "layout": { "height": 320 },
  "data": [ { "name": "Momentum", "activeWeight": 1.2, "activeReturn": 0.8, "mv": 420 } ],
  "axes": [ { "id": "x", "position": "bottom", "scale": "linear", "dataKey": "activeWeight", "label": "Active weight", "tick": { "format": { "type": "percent" } } },
            { "id": "y", "position": "left",   "scale": "linear", "dataKey": "activeReturn", "label": "Active return", "tick": { "format": { "type": "percent" } } } ],
  "series": [ { "mark": "scatter", "dataKey": "activeReturn", "nameKey": "name", "label": "Assets",
                "color": { "rule": "sign", "positive": { "token": "positive" }, "negative": { "token": "negative" } },
                "z": { "dataKey": "mv", "range": [40, 400], "label": "Market value" } } ],
  "references": [ { "mark": "line", "axis": "x", "value": 0, "color": { "token": "axis" } },
                  { "mark": "line", "axis": "y", "value": 0, "color": { "token": "axis" } } ],
  "legend": { "show": false } }
```

**10.7 `DataTable`** — see §5.6.

**10.8 `GroupAttributionTrend` page as a `dashboard`** — see §5.7; items are 10.3, 10.5, 10.2, 10.4 with `bind` from `total` select → `params.group` → `drill` `src`. Full file: `examples/charts/group-attribution-trend.dashboard.json`.

---

## 11. Validation, versioning, conformance

### 11.1 Artifacts
| Artifact | Status |
| :--- | :--- |
| `src/spec/schema.ts` — Zod 4 schema; `parseSpec()` is the only entry point into the renderer | done |
| `src/spec/validate.ts` — cross-field rules (§11.4) | done |
| `schema/dagr-chart-spec.schema.json` — JSON Schema 2020-12 generated from the Zod schema; a test fails if it is stale | done |
| `examples/charts/*.json` — the §10 cases plus polar, treemap, sankey, table and dashboard; tests check each passes both `validateSpec` (no errors, no warnings) and the JSON Schema (Ajv) | done |
| Snapshot tests of the rendered Recharts tree per example | with the renderer (step 2) |
| `backend/dagr_spec.py` — `emit_spec(dict) -> dict` validating with `jsonschema` before returning | with backend spec endpoints (step 5) |

Run `npm test` for the suite and `npm run schema` after any change to `schema.ts`.

### 11.2 Version policy
- `version` is semver. Renderer accepts `^1.x`.
- **Minor**: new optional fields, new `mark`/`scale`/`format.type` values, new kinds. Old renderers warn and ignore unknown optional fields; unknown enum values are **errors** (a renderer cannot draw a mark it does not know).
- **Major**: renamed/removed fields or changed required shapes. Ship a `migrate(spec)` for each major.
- `extensions.*` carries no compatibility promise.

### 11.3 Recharts adapter conformance (v1.0)

| Area | Status |
| :--- | :--- |
| `cartesian` all marks, stacks, dual axes, references, brush, sync | implemented |
| `format` DSL (all types) | implemented |
| `color` literal/palette/token/field/rule/gradient | implemented; `scale` sequential/diverging implemented via d3-scale |
| `annotations.at.x/y` | implemented; `anchor`/`offset` partial (Recharts label positions) |
| `axes[].sort` | implemented in adapter (sorts rows) |
| `tick.angle` | implemented; label collision not handled |
| `polar` pie/radar/radialBar | implemented |
| `hierarchy` treemap | implemented; `sunburst` v1.1 |
| `flow` sankey | implemented; `align` ignored |
| `funnel` | implemented |
| `table` | implemented; `pageSize` client-side only |
| `dashboard` | implemented; `src` requires the `fetcher` prop |
| `interactions.hover.dimOthers` on `line` | ignored (Recharts has no per-point opacity on lines) |
| `layout.aspect` | implemented |
| `process` | specified (v1.1); reference implementation: dagr-template `chart.flow@1` |
| `events` | specified (v1.1); reference implementation: dagr-template `table.events@1` |

The table above is the target for a Recharts adapter. Today `DagrChart` covers `process`, `events`, `funnel` and `table` (via the widgets); the rest is not rendered yet.

### 11.4 Cross-field rules (enforced by `validateSpec`)

Errors:
- **Version**: a top-level document needs `version` `1.x.y`. Charts embedded in a dashboard may omit it.
- **Axes**: ids unique; `band`/`point`/`time` axes need a `dataKey`; numeric `domain` min < max (use `reversed` to flip); `log` domain bounds > 0.
- **Series**: ids (`id` or `dataKey`) unique. `x` / `y` (default `"x"` / `"y"`) must name existing axes, and the `x` axis must sit at `bottom`/`top` and the `y` axis at `left`/`right`. Each bar/line/area series uses exactly one band/point/time axis: its x axis in vertical layout, its y axis when `layout.orientation` is `horizontal`. A scatter series' x axis needs a `dataKey`. `errorBar.of` names a bar, line or scatter series. A `stack` group may not mix bar and area, and all its series share axes.
- **References / annotations / brush**: axis ids must exist; `brush.dataKey` must be the `dataKey` of a band/point/time axis; `brush.start <= end`.
- **Polar**: `pie` can't be mixed with `radar`/`radialBar`; `radar` needs `polar.angleAxis`.
- **Hierarchy**: every node has a string name; values are non-negative numbers; a leaf needs a value.
- **Flow**: node ids unique; link endpoints name a node id (or a node index); no self-links; the graph must be acyclic (the error names the cycle).
- **Table**: column keys unique; `sort.key` and `totals.columns` keys must be column keys; `bar.domain` min < max.
- **Process**: stage ids unique; `transitions` need declared `stages`, name existing stages, never lead a stage to itself, and are not repeated.
- **Events**: `severityMap` values are levels; keys are non-empty and unique case-insensitively; `timeFormat.type` is `date` or `string`.
- **Dashboard**: item ids unique; spans fit the grid; exactly one of `chart`/`src`; `src` placeholders and `bind` keys name declared params; `bind.from` names another item.

Warnings (the document still parses):
- Unknown fields anywhere except inside colours (dropped from the result).
- A series/axis/column `dataKey`, `nameKey`, `rowKey`, `tooltip.groupBy`, `select.field`, a `process` `stageKey`/`itemKey`/`detailKey` or an `events` key that appears in no data row (only checked when `data` is non-empty).
- `seriesMeta` keys that match no series id.
- Per-row colours (`field`/`rule`/`scale`) on line or area series.

---

## 12. Migration plan

1. ✅ **`src/spec/`** — types, Zod schema, `format()`, `resolveColor()`, theme, JSON Schema export, `examples/charts/`, 107 tests. No UI change.
2. **`DagrChart` for `cartesian`** — bar/line/area/scatter + references + legend/tooltip via existing `ChartContainer`. Port `GroupExposureAnalysis` (uses `HorizontalBarChart` + `ClusteredBarChart`) as the first page.
3. **Replace the hard-coded pair** — `ComposedChart` and `MultiLineChart` become example 10.5 specs. Port `AttributionTrend` and `GroupAttributionTrend`.
4. **`scatter` + `table`** — port `AssetAttribution`, `FactorAttribution`, `PortfolioReturns`, `AttributionData`, `AttributionData-2`.
5. **Backend emits specs** — move row transforms from `app/*.tsx` into `backend/` and add `GET /api/charts/{page}` returning a `dashboard` document; pages become `<DagrDashboard spec={…}/>`. Keep `/api/<dataset>` endpoints for raw data.
6. **Delete** `ModularLineChart`, `GroupWeightBarChart`, then the remaining bespoke chart components once no page imports them.
7. **Polar / hierarchy / flow / process / events** only when a page needs them; they are specified so producers can start emitting them.

Each step is independently shippable and keeps the current pages working until they are ported.

---

## 13. Decisions log

| Decision | Chosen | Rejected |
| :--- | :--- | :--- |
| Chart `kind` granularity | Coordinate system (`cartesian`, `polar`, …) + per-series `mark` | One kind per Recharts root |
| Axis identity | `axes[]` with `id` + `position` + `scale` | `xAxis`/`yAxis` objects, `categoryAxis`/`valueAxis` |
| `seriesMeta` key | Series `id` (defaults to `dataKey`) | `dataKey` |
| Scale vocabulary | `band/point/linear/log/sqrt/time` | Recharts `category/number` |
| Colour | `Color` union incl. tokens and rules | Separate `fill`/`stroke`/`colors[]`/`colorMode` |
| Orientation | `layout.orientation` on the document | Per-kind `orientation` |
| Formatting | Declarative DSL | Function props |
| Drill-down | Renderer events + `dashboard.bind` | Page-specific callbacks |
| Routing string (`chartType: "…#line"`) | Dropped | — |
| Unknown enum values | Hard error | Silent fallback |
| Lazy dashboard items | `src` URL beside `chart` | `chart: { "$ref": … }`: it made `chart` a union with ambiguous errors |
| Unknown keys inside a colour | Error (closed objects) | Warning: a nearly-right colour could silently become a different form |
| Source of truth for types | Zod schema → `z.infer` → types, JSON Schema | Hand-written types beside a schema |
| Date handling | UTC, small built-in token set | `date-fns` dependency; local time (shifts by viewer timezone) |
| Default locale | `en-US` | Runtime default (server/client hydration mismatch) |
| Stage-bin chart name | `process` | `flow` (already the Sankey kind), `stateMachine` (implies event-driven transitions the chart does not model) |
| Event list | Its own `events` kind | A `table` preset: severity reading, level filter and time ordering are semantics a plain table does not have |
| Severity reading | Fixed alias table in the spec, `severityMap` to override | Renderer-specific guessing (two renderers would disagree on the same log) |
