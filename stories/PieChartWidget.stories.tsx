import type { Meta, StoryObj } from "@storybook/react-vite";

import { empty, exposureRows, failed, query, WidgetHarness } from "../src/components/widgets/fixtures";
import { PieChartWidget } from "../src/components/widgets/PieChartWidget";

const byDesk = ["rates", "equities", "credit"].map((desk) => ({
  desk,
  mv: exposureRows.filter((r) => r.desk === desk).reduce((s, r) => s + Number(r.mv_usd), 0),
}));
const spec = {
  type: "chart.pie@1",
  title: "Exposure by desk",
  encoding: { category: "desk", value: "mv" },
  options: { format: "currency" },
  interactions: [{ event: "select" as const, set: { param: "desk", from: "encoding.category" }, toggle: true }],
};
const data = query(byDesk, [
  { name: "desk", role: "dimension" },
  { name: "mv", role: "measure", format: "currency" },
]);

const meta: Meta<typeof WidgetHarness> = {
  title: "Dashboards/Widgets/Pie",
  component: WidgetHarness,
  parameters: { layout: "centered" },
  args: { component: PieChartWidget, width: 480 },
};
export default meta;
type Story = StoryObj<typeof WidgetHarness>;

export const ByDesk: Story = { args: { spec, data } };
export const Selected: Story = { args: { spec, data, initialParams: { desk: "equities" } } };
/** Seven tickers: the smallest fold into "Other" (max 6 slices). */
export const FoldsIntoOther: Story = {
  args: {
    spec: { ...spec, title: "Exposure by ticker", encoding: { category: "ticker", value: "mv_usd" } },
    data: query(exposureRows, [{ name: "ticker" }, { name: "mv_usd", format: "currency" }]),
  },
};
export const Empty: Story = { args: { spec, data: empty } };
export const Error: Story = { args: { spec, data: failed } };
export const Dark: Story = { args: { spec, data, dark: true } };
