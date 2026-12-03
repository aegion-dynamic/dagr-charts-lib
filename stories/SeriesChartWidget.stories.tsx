import type { Meta, StoryObj } from "@storybook/react-vite";

import { empty, failed, loading, portfolioColumns, portfolioRows, query, varColumns, varRows, WidgetHarness } from "../src/components/widgets/fixtures";
import { AreaChartWidget, LineChartWidget } from "../src/components/widgets/SeriesChartWidget";

const varTrend = {
  type: "chart.line@1",
  title: "VaR trend by desk",
  encoding: { x: "as_of_date", y: "var", series: "desk" },
  options: { yFormat: "currency", legend: "bottom" },
  interactions: [{ event: "brush" as const, set: { param: "date_range", from: "encoding.x" } }],
};
const portfolioVsBenchmark = {
  type: "chart.line@1",
  title: "Portfolio vs benchmark",
  encoding: { x: "as_of_date", y: "portfolio" },
  options: { yFormat: "percent", legend: "bottom", secondary: "benchmark" },
};

const meta: Meta<typeof WidgetHarness> = {
  title: "Dashboards/Widgets/Line and area",
  component: WidgetHarness,
  parameters: { layout: "centered" },
  args: { component: LineChartWidget, minHeight: 320 },
};
export default meta;
type Story = StoryObj<typeof WidgetHarness>;

/** Three desks: legend plus direct end labels; drag across the plot to brush a range. */
export const SeriesWithBrush: Story = { args: { spec: varTrend, data: query(varRows, varColumns) } };
export const SecondaryMeasure: Story = { args: { spec: portfolioVsBenchmark, data: query(portfolioRows, portfolioColumns) } };
export const Area: Story = {
  args: { component: AreaChartWidget, spec: { ...varTrend, type: "chart.area@1" }, data: query(varRows, varColumns) },
};
export const Refetching: Story = { args: { spec: varTrend, data: query(varRows, varColumns, { status: "loading" }) } };
export const Loading: Story = { args: { spec: varTrend, data: loading } };
export const Empty: Story = { args: { spec: varTrend, data: empty } };
export const Error: Story = { args: { spec: varTrend, data: failed } };
export const Dark: Story = { args: { spec: varTrend, data: query(varRows, varColumns), dark: true } };
