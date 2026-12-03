/**
 * Stories for the second widget wave: scatter, heatmap, waterfall, funnel,
 * treemap, and the bar / KPI / table extensions. Data is shaped like the
 * Al Tasnim bundle's derived sources (projects.evm, rmc cube tests, finance
 * P&L, crm.tenders, vansales.sales, og.client-scorecard).
 */
import type { Meta, StoryObj } from "@storybook/react-vite";

import { BarChartWidget } from "../src/components/widgets/BarChartWidget";
import { empty, loading, query, WidgetHarness } from "../src/components/widgets/fixtures";
import { FunnelChartWidget } from "../src/components/widgets/FunnelChartWidget";
import { HeatmapWidget } from "../src/components/widgets/HeatmapWidget";
import { KpiWidget } from "../src/components/widgets/KpiWidget";
import { ScatterChartWidget } from "../src/components/widgets/ScatterChartWidget";
import { TableWidget } from "../src/components/widgets/TableWidget";
import { TreemapChartWidget } from "../src/components/widgets/TreemapChartWidget";
import { WaterfallChartWidget } from "../src/components/widgets/WaterfallChartWidget";

const meta: Meta<typeof WidgetHarness> = {
  title: "Dashboards/Widgets/More charts",
  component: WidgetHarness,
  parameters: { layout: "centered" },
  args: { minHeight: 300 },
};
export default meta;
type Story = StoryObj<typeof WidgetHarness>;

const OMR = { format: "currency", unit: "OMR" } as const;

// --- Scatter: CPI x SPI by project, sized by contract value ---------------------------------
const evm = query(
  [
    { project_id: "OG-001", division: "Oil & Gas", cpi: 1.04, spi: 0.98, contract_omr: 48_000_000 },
    { project_id: "OG-002", division: "Oil & Gas", cpi: 0.97, spi: 0.93, contract_omr: 31_000_000 },
    { project_id: "OG-003", division: "Oil & Gas", cpi: 1.01, spi: 1.02, contract_omr: 22_000_000 },
    { project_id: "CON-001", division: "Construction", cpi: 0.92, spi: 0.88, contract_omr: 26_000_000 },
    { project_id: "CON-002", division: "Construction", cpi: 0.95, spi: 0.96, contract_omr: 18_000_000 },
    { project_id: "RDS-001", division: "Roads", cpi: 1.06, spi: 1.01, contract_omr: 14_000_000 },
    { project_id: "RDS-002", division: "Roads", cpi: 1.02, spi: 0.94, contract_omr: 6_000_000 },
    { project_id: "FIN-001", division: "Finishes", cpi: 0.99, spi: 0.86, contract_omr: 4_000_000 },
  ],
  [
    { name: "project_id", role: "id" },
    { name: "division", role: "dimension" },
    { name: "cpi", role: "measure", format: "decimal" },
    { name: "spi", role: "measure", format: "decimal" },
    { name: "contract_omr", role: "measure", ...OMR },
  ],
);
export const ScatterQuadrants: Story = {
  args: {
    component: ScatterChartWidget,
    spec: {
      type: "chart.scatter@1",
      title: "Cost vs schedule performance",
      encoding: { x: "spi", y: "cpi", size: "contract_omr", series: "division", label: "project_id" },
      options: { referenceLines: { x: 1, y: 1 }, labels: true, xLabel: "SPI", yLabel: "CPI" },
      interactions: [{ event: "select", set: { param: "project", from: "encoding.label" }, toggle: true }],
    },
    data: evm,
    width: 720,
    minHeight: 360,
  },
};
export const ScatterDark: Story = { args: { ...ScatterQuadrants.args, dark: true } };

// --- Heatmap: cube-test failure rate, plant x month (story 3: P07 from March 2026) ---------
const months = Array.from({ length: 18 }, (_, i) => `${2025 + Math.floor((i + 5) / 12)}-${String(((i + 5) % 12) + 1).padStart(2, "0")}-01`);
const plants = ["P01", "P02", "P03", "P05", "P07", "P09", "P12"];
const cube = query(
  plants.flatMap((p, pi) =>
    months.map((m, mi) => ({
      plant_id: p,
      period: m,
      failure_rate: p === "P07" && m >= "2026-03-01" ? 0.055 + ((mi * 7) % 5) * 0.002 : 0.012 + ((pi * 13 + mi * 7) % 9) * 0.001,
    })),
  ),
  [
    { name: "plant_id", role: "dimension" },
    { name: "period", type: "date", role: "time" },
    { name: "failure_rate", role: "measure", format: "percent" },
  ],
);
export const HeatmapSequential: Story = {
  args: {
    component: HeatmapWidget,
    spec: {
      type: "chart.heatmap@1",
      title: "Cube-test failure rate by plant",
      encoding: { x: "period", y: "plant_id", value: "failure_rate" },
      interactions: [{ event: "select", set: { param: "plant", from: "encoding.y" }, toggle: true }],
    },
    data: cube,
    width: 760,
  },
};
export const HeatmapDivergingLabels: Story = {
  args: {
    component: HeatmapWidget,
    spec: {
      type: "chart.heatmap@1",
      title: "Margin vs plan (pp) by division",
      encoding: { x: "period", y: "division", value: "delta" },
      options: { scale: "diverging", midpoint: 0, labels: true, format: "percent" },
    },
    data: query(
      ["Oil & Gas", "Construction", "Roads", "Ready-mix"].flatMap((d, di) =>
        months.slice(-6).map((m, mi) => ({ division: d, period: m, delta: (((di * 5 + mi * 3) % 9) - 4) / 100 })),
      ),
      [
        { name: "division", role: "dimension" },
        { name: "period", type: "date", role: "time" },
        { name: "delta", role: "measure", format: "percent" },
      ],
    ),
    width: 640,
  },
};
export const HeatmapDark: Story = { args: { ...HeatmapSequential.args, dark: true } };

// --- Waterfall: revenue to contribution -----------------------------------------------------
const bridge = query(
  [
    { step: "Revenue", value_omr: 310_000_000 },
    { step: "Materials", value_omr: -128_000_000 },
    { step: "Labour", value_omr: -84_000_000 },
    { step: "Subcontract", value_omr: -41_000_000 },
    { step: "Plant & fleet", value_omr: -22_000_000 },
    { step: "Other income", value_omr: 4_500_000 },
    { step: "Contribution", value_omr: null },
  ],
  [
    { name: "step", role: "dimension" },
    { name: "value_omr", role: "measure", ...OMR },
  ],
);
export const Waterfall: Story = {
  args: {
    component: WaterfallChartWidget,
    spec: { type: "chart.waterfall@1", title: "Revenue to contribution, FY2026 YTD", encoding: { category: "step", value: "value_omr" }, options: { totals: ["Revenue", "Contribution"] } },
    data: bridge,
    width: 720,
  },
};
export const WaterfallDark: Story = { args: { ...Waterfall.args, dark: true } };

// --- Funnel: tender stages --------------------------------------------------------------------
export const Funnel: Story = {
  args: {
    component: FunnelChartWidget,
    spec: {
      type: "chart.funnel@1",
      title: "Tender funnel, FY2026",
      encoding: { category: "stage", value: "bids" },
      interactions: [{ event: "select", set: { param: "stage", from: "encoding.category" }, toggle: true }],
    },
    data: query(
      [
        { stage: "Enquiries", bids: 412 },
        { stage: "Qualified", bids: 188 },
        { stage: "Submitted", bids: 96 },
        { stage: "Shortlisted", bids: 41 },
        { stage: "Won", bids: 17 },
      ],
      [
        { name: "stage", role: "dimension" },
        { name: "bids", role: "measure", format: "integer" },
      ],
    ),
    width: 560,
  },
};

// --- Treemap: sales by channel -> brand --------------------------------------------------------
export const TreemapGrouped: Story = {
  args: {
    component: TreemapChartWidget,
    spec: { type: "chart.treemap@1", title: "Sales by channel and brand", encoding: { category: "brand", value: "sales_omr", series: "channel" } },
    data: query(
      ["Modern trade", "Traditional", "HoReCa", "Institutional"].flatMap((c, ci) =>
        ["Al Safi", "Nada", "Tilda", "Americana", "Lurpak", "Almarai"].map((b, bi) => ({ channel: c, brand: b, sales_omr: (6 - ci) * (7 - bi) * 120_000 + ((ci * 3 + bi) % 4) * 40_000 })),
      ),
      [
        { name: "channel", role: "dimension" },
        { name: "brand", role: "dimension" },
        { name: "sales_omr", role: "measure", ...OMR },
      ],
    ),
    width: 720,
  },
};
export const TreemapDark: Story = { args: { ...TreemapGrouped.args, dark: true } };

// --- Bar extensions ---------------------------------------------------------------------------
const util = query(
  ["Tipper", "Mixer", "Excavator", "Crane", "Bus", "Pickup", "Loader"].flatMap((cls, i) => [
    { asset_class: cls, state: "Working", hours: 4200 - i * 310 },
    { asset_class: cls, state: "Idle", hours: 900 + i * 120 },
    { asset_class: cls, state: "Breakdown", hours: 180 + ((i * 37) % 160) },
  ]),
  [
    { name: "asset_class", role: "dimension" },
    { name: "state", role: "dimension" },
    { name: "hours", role: "measure", format: "integer" },
  ],
);
export const BarStacked: Story = {
  args: { component: BarChartWidget, spec: { type: "chart.bar@1", title: "Hours by state", encoding: { x: "asset_class", y: "hours", series: "state" }, options: { stack: true, sort: "desc" } }, data: util, width: 720 },
};
export const BarStackedPercent: Story = {
  args: { component: BarChartWidget, spec: { type: "chart.bar@1", title: "Share of hours by state", encoding: { x: "asset_class", y: "hours", series: "state" }, options: { stack: "percent" } }, data: util, width: 720 },
};
export const BarHorizontalStacked: Story = {
  args: {
    component: BarChartWidget,
    spec: { type: "chart.bar@1", title: "Hours by class", encoding: { x: "asset_class", y: "hours", series: "state" }, options: { stack: true, orientation: "horizontal", sort: "desc" } },
    data: util,
    width: 640,
    minHeight: 200,
  },
};
export const BarHorizontalRanking: Story = {
  args: {
    component: BarChartWidget,
    spec: { type: "chart.bar@1", title: "Variation orders awaiting decision", encoding: { x: "project_id", y: "value_omr" }, options: { orientation: "horizontal" } },
    data: query(
      [
        { project_id: "CON-001 Muscat Hills towers", value_omr: 2_400_000 },
        { project_id: "OG-002 Amal cluster", value_omr: 1_650_000 },
        { project_id: "CON-002", value_omr: 990_000 },
        { project_id: "RDS-001", value_omr: 410_000 },
      ],
      [
        { name: "project_id", role: "dimension" },
        { name: "value_omr", role: "measure", ...OMR },
      ],
    ),
    width: 560,
    minHeight: 160,
  },
};
export const BarHorizontalDark: Story = { args: { ...BarHorizontalStacked.args, dark: true } };

// --- KPI extensions ---------------------------------------------------------------------------
const trend = (values: number[], fmt: "currency" | "percent") =>
  query(
    values.map((v, i) => ({ period: `2026-${String(i + 1).padStart(2, "0")}-01`, value: v, target: fmt === "percent" ? 0.035 : 30_000_000 })),
    [
      { name: "period", type: "date", role: "time" },
      { name: "value", role: "measure", format: fmt, ...(fmt === "currency" ? { unit: "OMR" } : {}) },
      { name: "target", role: "measure", format: fmt },
    ],
  );
export const KpiSparkline: Story = {
  args: {
    component: KpiWidget,
    spec: { type: "kpi@1", title: "Group revenue (monthly)", encoding: { value: "value", x: "period" }, options: { format: "currency", compact: true } },
    data: trend([24.1e6, 25.3e6, 22.8e6, 26.9e6, 27.4e6, 26.1e6, 24.9e6, 28.2e6, 29.0e6, 30.6e6], "currency"),
    width: 320,
  },
};
export const KpiTargetMet: Story = {
  args: {
    component: KpiWidget,
    spec: { type: "kpi@1", title: "Revenue vs plan", encoding: { value: "value", x: "period" }, options: { format: "currency", compact: true, targetColumn: "target" } },
    data: trend([24.1e6, 25.3e6, 22.8e6, 26.9e6, 27.4e6, 26.1e6, 24.9e6, 28.2e6, 29.0e6, 30.6e6], "currency"),
    width: 320,
  },
};
export const KpiTargetMissedDownIsGood: Story = {
  args: {
    component: KpiWidget,
    spec: { type: "kpi@1", title: "Cube-test failure rate", encoding: { value: "value", x: "period" }, options: { format: "percent", target: 0.02, upIsGood: false } },
    data: trend([0.014, 0.015, 0.031, 0.044, 0.052, 0.058], "percent"),
    width: 320,
  },
};
export const KpiDark: Story = { args: { ...KpiTargetMet.args, dark: true } };

// --- Table extensions -------------------------------------------------------------------------
export const TableStatusAndBars: Story = {
  args: {
    component: TableWidget,
    spec: {
      type: "table@1",
      title: "O&G client scorecard",
      options: {
        columns: [
          { name: "contract", label: "Contract" },
          { name: "client", label: "Client" },
          { name: "rag", label: "Status", status: true },
          { name: "cpi", label: "CPI", format: "decimal", rag: { good: 1, bad: 0.95 } },
          { name: "trir", label: "TRIR", format: "decimal", rag: { good: 0.3, bad: 0.5, upIsGood: false } },
          { name: "earned_omr", label: "Earned", bar: true },
        ],
      },
    },
    data: query(
      [
        { contract: "OG-001 Nimr", client: "PDO", rag: "Green", cpi: 1.04, trir: 0.21, earned_omr: 31_400_000 },
        { contract: "OG-002 Amal", client: "PDO", rag: "Amber", cpi: 0.97, trir: 0.34, earned_omr: 19_800_000 },
        { contract: "OG-003 Marmul", client: "PDO", rag: "Green", cpi: 1.01, trir: 0.18, earned_omr: 12_100_000 },
        { contract: "OG-004 OQ8 gas station", client: "OQ", rag: "Red", cpi: 0.91, trir: 0.62, earned_omr: 8_600_000 },
      ],
      [
        { name: "contract", role: "dimension" },
        { name: "client", role: "dimension" },
        { name: "rag", role: "dimension" },
        { name: "cpi", role: "measure", format: "decimal" },
        { name: "trir", role: "measure", format: "decimal" },
        { name: "earned_omr", role: "measure", ...OMR },
      ],
    ),
    width: 760,
  },
};
export const TableStatusDark: Story = { args: { ...TableStatusAndBars.args, dark: true } };

export const LoadingHeatmap: Story = { args: { component: HeatmapWidget, spec: HeatmapSequential.args!.spec!, data: loading } };
export const EmptyFunnel: Story = { args: { component: FunnelChartWidget, spec: Funnel.args!.spec!, data: empty } };
