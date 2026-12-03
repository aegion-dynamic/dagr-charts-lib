/**
 * Stories for the process flow (`chart.flow@1`) and the event list
 * (`table.events@1`). The flow takes a plain list of articles with the stage
 * each is in; the event list takes a log with severity, time and line.
 */
import type { Meta, StoryObj } from "@storybook/react-vite";

import { EventListWidget } from "../src/components/widgets/EventListWidget";
import { empty, loading, query, WidgetHarness } from "../src/components/widgets/fixtures";
import { ProcessFlowWidget } from "../src/components/widgets/ProcessFlowWidget";

const meta: Meta<typeof WidgetHarness> = {
  title: "Dashboards/Widgets/Flow and events",
  component: WidgetHarness,
  parameters: { layout: "centered" },
  args: { minHeight: 240, width: 980 },
};
export default meta;
type Story = StoryObj<typeof WidgetHarness>;

// --- Process flow: editorial articles, one row each ------------------------------------------
const STAGES = ["Draft", "Edit", "Legal review", "Scheduled", "Published", "Rejected"];
const AUTHORS = ["N. Al Harthy", "S. Menon", "R. Kapoor", "L. Haddad", "M. Al Balushi", "J. Ortega"];
const TOPICS = ["Port expansion", "Desalination", "Road safety", "Solar tender", "Cement prices", "Rail link", "Fisheries", "Tourism visas", "Water tariffs", "Logistics hub"];
// Stage counts: plenty in Edit, a jam in Legal review, a few rejected.
const PLAN = [4, 7, 9, 3, 12, 2];
const articleRows = PLAN.flatMap((n, si) =>
  Array.from({ length: n }, (_, i) => {
    const k = si * 13 + i;
    return {
      article_id: `ART-${String(1000 + k)}`,
      title: `${TOPICS[k % TOPICS.length]} ${["update", "explainer", "interview", "analysis"][k % 4]}`,
      author: AUTHORS[k % AUTHORS.length],
      stage: STAGES[si],
      days_in_stage: (k * 7) % 11,
    };
  }),
);
const articles = query(
  articleRows.map((r) => ({ ...r, who: `${r.author} · ${r.days_in_stage}d in stage` })),
  [
    { name: "article_id", role: "id" },
    { name: "title", role: "dimension" },
    { name: "author", role: "dimension" },
    { name: "stage", role: "dimension" },
    { name: "who", role: "dimension" },
    { name: "days_in_stage", role: "measure" },
  ],
);

export const ArticleWorkflow: Story = {
  args: {
    component: ProcessFlowWidget,
    spec: {
      type: "chart.flow@1",
      title: "Article pipeline",
      encoding: { category: "stage", label: "title", detail: "who" },
      options: {
        stages: [
          "Draft",
          "Edit",
          "Legal review",
          "Scheduled",
          { name: "Published", tone: "good" },
          { name: "Rejected", column: 4, tone: "critical" },
        ],
        transitions: [
          { from: "Draft", to: "Edit" },
          { from: "Edit", to: "Legal review" },
          { from: "Legal review", to: "Scheduled" },
          { from: "Scheduled", to: "Published" },
          { from: "Legal review", to: "Rejected" },
          { from: "Edit", to: "Scheduled", label: "no legal" },
          { from: "Legal review", to: "Edit", label: "changes" },
        ],
      },
      interactions: [{ event: "select", set: { param: "stage", from: "encoding.category" }, toggle: true }],
    },
    data: articles,
  },
};

export const InferredStages: Story = {
  args: {
    component: ProcessFlowWidget,
    spec: { type: "chart.flow@1", title: "Stages as found in the data", encoding: { category: "stage", label: "article_id" } },
    data: articles,
    width: 720,
  },
};

export const FlowWithUnmappedAndEmpty: Story = {
  args: {
    component: ProcessFlowWidget,
    spec: {
      type: "chart.flow@1",
      title: "Declared flow with an empty stage",
      encoding: { category: "stage", label: "title" },
      options: { stages: ["Draft", "Edit", "Copy desk", "Legal review", { name: "Published", tone: "good" }] },
    },
    data: articles,
  },
};

export const FlowLoading: Story = {
  args: { component: ProcessFlowWidget, spec: { type: "chart.flow@1", title: "Loading", encoding: { category: "stage" } }, data: loading },
};

// --- Event list: plant / pipeline log -------------------------------------------------------
const LINES: [string, string, string][] = [
  ["INFO", "dag-executor", "pipeline projects.evm run 4812 started (trigger=schedule, nodes=14)"],
  ["DEBUG", "dag-executor", "node load_wbs: read 18,402 rows from s3://dagr-raw/primavera/2026-12-03/wbs.parquet in 1.8s"],
  ["WARN", "data-source-service", "column contract_omr has 3 null values in version 57; treated as 0 in sum()"],
  ["INFO", "data-source-service", "materialised projects.evm version 57 (8 rows, 2.1 KB)"],
  ["ERROR", "adapter.primavera", "GET /api/v2/projects/OG-004/activities failed: 504 Gateway Timeout after 30000ms (attempt 3/3)"],
  ["WARNING", "dag-executor", "node join_actuals: 12 activities have no cost code; dropped"],
  ["CRITICAL", "dag-executor", "pipeline finance.pnl run 4813 failed: node fx_convert raised KeyError('OMR→USD rate missing for 2026-12-02')\n  at fx_convert (pipelines/finance/fx.py:88)\n  at run_node (dag_executor/runner.py:212)"],
  ["info", "bootstrap", "applied bundle al-tasnim@dev: 0 created, 3 updated, 0 pruned"],
  ["notice", "auth", "user role binding changed: qhse-lead → qhse-manager"],
  ["error", "adapter.sap", "RFC_READ_TABLE timed out on table BSEG (filter BUDAT >= 20261101)"],
  ["warn", "scheduler", "run queue depth 17 exceeds soft limit 10; delaying low-priority pipelines"],
  ["debug", "scheduler", "tick 2026-12-03T14:00:00Z: 6 due, 2 skipped (already running)"],
];
const T0 = Date.UTC(2026, 11, 3, 14, 0, 0);
const eventRows = Array.from({ length: 60 }, (_, i) => {
  const [sev, src, msg] = LINES[(i * 7) % LINES.length];
  return { ts: new Date(T0 - i * 97_000).toISOString(), severity: sev, service: src, line: msg };
});
const events = query(eventRows, [
  { name: "ts", type: "datetime", role: "time" },
  { name: "severity", role: "dimension" },
  { name: "service", role: "dimension" },
  { name: "line", role: "dimension" },
]);

export const EventLog: Story = {
  args: {
    component: EventListWidget,
    spec: {
      type: "table.events@1",
      title: "Platform events",
      encoding: { time: "ts", severity: "severity", message: "line", source: "service" },
      options: { pageSize: 15 },
    },
    data: events,
  },
};

export const EventLogMinimal: Story = {
  args: {
    component: EventListWidget,
    spec: {
      type: "table.events@1",
      title: "Three columns only",
      encoding: { time: "ts", severity: "severity", message: "line" },
      options: { pageSize: 10, search: false },
      interactions: [{ event: "select", set: { param: "event_ts", from: "column.ts" }, toggle: true }],
    },
    data: events,
    width: 760,
  },
};

export const EventLogEmpty: Story = {
  args: { component: EventListWidget, spec: { type: "table.events@1", title: "No events", encoding: { time: "ts", severity: "severity", message: "line" } }, data: empty },
};
