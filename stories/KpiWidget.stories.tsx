import type { Meta, StoryObj } from "@storybook/react-vite";

import { empty, failed, loading, query, WidgetHarness } from "../src/components/widgets/fixtures";
import { KpiWidget } from "../src/components/widgets/KpiWidget";

const varSpec = {
  type: "kpi@1",
  title: "VaR (99%)",
  data: { dataSource: "risk.var-by-desk", measures: [{ column: "var_99", agg: "sum" as const, as: "value" }] },
  encoding: { value: "value" },
  options: { format: "currency", compact: true },
  compare: { shift: { column: "as_of_date", by: "-1d" }, show: "percent" as const },
};
const value = (v: number) => query([{ value: v }], [{ name: "value", role: "measure", format: "currency" }]);

const meta: Meta<typeof WidgetHarness> = {
  title: "Dashboards/Widgets/KPI",
  component: WidgetHarness,
  parameters: { layout: "centered" },
  args: { component: KpiWidget, width: 320 },
};
export default meta;
type Story = StoryObj<typeof WidgetHarness>;

export const WithDelta: Story = { args: { spec: varSpec, data: value(831_750), compareData: value(802_100) } };
/** VaR going up is bad: set `options.upIsGood: false`. */
export const RiskUpIsBad: Story = {
  args: { spec: { ...varSpec, options: { ...varSpec.options, upIsGood: false } }, data: value(831_750), compareData: value(802_100) },
};
export const PnlBySign: Story = {
  args: {
    spec: { type: "kpi@1", title: "Daily P&L", encoding: { value: "value" }, options: { format: "currency", trendFromSign: true } },
    data: value(-12_800),
  },
};
export const PercentBoth: Story = {
  args: {
    spec: { ...varSpec, title: "Return (period)", options: { format: "percent" }, compare: { shift: { column: "as_of_date", by: "-1m" }, show: "both" as const } },
    data: query([{ value: 0.0412 }], []),
    compareData: query([{ value: 0.0365 }], []),
  },
};
export const Loading: Story = { args: { spec: varSpec, data: loading } };
export const Empty: Story = { args: { spec: varSpec, data: empty } };
export const Error: Story = { args: { spec: varSpec, data: failed } };
export const Dark: Story = { args: { spec: varSpec, data: value(831_750), compareData: value(802_100), dark: true } };
