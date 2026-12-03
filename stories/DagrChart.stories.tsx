import type { Meta, StoryObj } from "@storybook/react-vite";

import process from "../examples/charts/article-process.json";
import events from "../examples/charts/platform-events.json";
import scatter from "../examples/charts/active-scatter.json";
import { DagrChart } from "../src/components/DagrChart";
import { parseSpec } from "../src/spec/parse";
import type { ChartSpec } from "../src/spec/types";

const meta: Meta<typeof DagrChart> = {
  title: "Chart spec/DagrChart",
  component: DagrChart,
  decorators: [(S) => <div style={{ maxWidth: 960 }} className="bg-cds-layer-01 p-4"><S /></div>],
};
export default meta;
type Story = StoryObj<typeof DagrChart>;

export const Process: Story = { args: { spec: parseSpec(process) as ChartSpec } };
export const Events: Story = { args: { spec: parseSpec(events) as ChartSpec } };
/** A kind the components don't render yet shows a notice. */
export const NotYetRendered: Story = { args: { spec: parseSpec(scatter) as ChartSpec } };
