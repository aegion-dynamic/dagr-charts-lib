import type { Meta, StoryObj } from "@storybook/react-vite";

import { BarChartWidget } from "../src/components/widgets/BarChartWidget";
import { empty, exposureByTicker, failed, loading, monthlyColumns, monthlyRows, query, varColumns, varRows, WidgetHarness } from "../src/components/widgets/fixtures";

const exposure = {
  type: "chart.bar@1",
  title: "Exposure by ticker",
  encoding: { x: "ticker", y: "mv" },
  options: { yFormat: "currency" },
  interactions: [{ event: "select" as const, set: { param: "selected_ticker", from: "encoding.x" }, toggle: true }],
};
const exposureData = query(exposureByTicker, [
  { name: "ticker", role: "dimension" },
  { name: "mv", role: "measure", format: "currency" },
]);

const meta: Meta<typeof WidgetHarness> = {
  title: "Dashboards/Widgets/Bar",
  component: WidgetHarness,
  parameters: { layout: "centered" },
  args: { component: BarChartWidget, minHeight: 320 },
};
export default meta;
type Story = StoryObj<typeof WidgetHarness>;

/** Click a bar to select it (writes selected_ticker); click again to clear. */
export const SelectToFilter: Story = { args: { spec: exposure, data: exposureData } };
export const WithSelection: Story = { args: { spec: exposure, data: exposureData, initialParams: { selected_ticker: "AAPL" } } };
export const MonthlyColorBySign: Story = {
  args: {
    spec: { type: "chart.bar@1", title: "Monthly returns", encoding: { x: "as_of_date", y: "monthly" }, options: { yFormat: "percent", colorBySign: true } },
    data: query(monthlyRows, monthlyColumns),
  },
};
export const GroupedBySeries: Story = {
  args: {
    spec: { type: "chart.bar@1", title: "VaR by desk (last 7 days)", encoding: { x: "as_of_date", y: "var", series: "desk" }, options: { yFormat: "currency" } },
    data: query(varRows.filter((r) => String(r.as_of_date) >= "2026-11-01"), varColumns),
  },
};
export const Loading: Story = { args: { spec: exposure, data: loading } };
export const Empty: Story = { args: { spec: exposure, data: empty } };
export const Error: Story = { args: { spec: exposure, data: failed } };
export const Dark: Story = { args: { spec: exposure, data: exposureData, initialParams: { selected_ticker: "MSFT" }, dark: true } };
