# Widget types ↔ chart-spec kinds

There are two specs here, for two jobs:

- **Dashboard widgets** (`catalogue.json`, dashboard YAML in dagr-template): a widget names a data source **query**
  and maps result columns to channels (`encoding`). The renderer runs the query; the widget gets rows. Built for
  dashboards an enterprise configures.
- **Chart documents** (`dagr-chart-spec`, [chart-spec.md](chart-spec.md)): a self-contained document with the
  **rows inline** and every presentation choice (axes, series, colours, formats) spelled out. Built for backends and
  agents that emit a finished chart.

The widget components are the renderer for both: `DagrChart` maps a chart document onto a widget spec
(`specToWidget` in `src/components/DagrChart.tsx`).

| Widget type | Chart-spec kind | Mapping | Renders via `DagrChart` |
| :--- | :--- | :--- | :---: |
| `chart.flow@1` | `process` | `stageKey` → `encoding.category`, `itemKey` → `label`, `detailKey` → `detail`; `stages[].id` → `options.stages[].name` | yes |
| `table.events@1` | `events` | `timeKey` / `severityKey` / `messageKey` / `sourceKey` → `time` / `severity` / `message` / `source`; `order: data` → `query` | yes |
| `chart.funnel@1` | `funnel` | `nameKey` → `category`, `dataKey` → `value` | yes |
| `table@1` | `table` | `columns[].key` → `options.columns[].name`; format DSL → widget format names | yes |
| `chart.line@1`, `chart.area@1`, `chart.bar@1`, `chart.scatter@1`, `chart.waterfall@1` | `cartesian` | series marks, axes | not yet |
| `chart.pie@1`, `gauge@1` | `polar` | `pie` / `radialBar` series | not yet |
| `chart.treemap@1` | `hierarchy` | flat rows + parent ↔ tree | not yet |
| — | `flow` (Sankey) | no widget yet | no |
| `kpi@1`, `stat.strip@1`, `chart.heatmap@1` | — | the spec has no kind yet | — |
| `filter.*`, `text.markdown@1`, `container@1`, `pin@1` | — | dashboard-only | — |

## What is lost each way

- Chart document → widget: per-series colours and the format DSL are coarser in widgets (they use the palette in
  order and five format names); `references`, `annotations`, `brush` and `extensions` are dropped.
- Widget → chart document: the query (`data`), `interactions` that write params, and `visibility` have no place in a
  chart document; it carries rows, not a query.

When a kind and a widget disagree on behaviour, the spec section and the component's doc comment must be changed
together (see [adding-a-chart.md](adding-a-chart.md)).
