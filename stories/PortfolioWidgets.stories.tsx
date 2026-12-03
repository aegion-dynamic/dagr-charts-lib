import type { Meta, StoryObj } from "@storybook/react-vite";

import { empty, failed, query, WidgetHarness } from "../src/components/widgets/fixtures";
import { GaugeWidget } from "../src/components/widgets/GaugeWidget";
import { PieChartWidget } from "../src/components/widgets/PieChartWidget";
import { StatStripWidget } from "../src/components/widgets/StatStripWidget";

/** Portfolio home widgets (project-portfolio → home): risk gauge, asset stage strip, health donut. */
const meta: Meta<typeof WidgetHarness> = {
  title: "Dashboards/Widgets/Portfolio",
  component: WidgetHarness,
  parameters: { layout: "centered" },
  args: { width: 480 },
};
export default meta;
type Story = StoryObj<typeof WidgetHarness>;

const gauge = {
  type: "gauge@1",
  title: "Portfolio risk level",
  encoding: { value: "risk" },
  options: {
    min: 0,
    max: 100,
    bands: [
      { to: 25, tone: "good", label: "Low risk" },
      { to: 50, tone: "warning", label: "Moderate risk" },
      { to: 75, tone: "serious", label: "Elevated risk" },
      { to: 100, tone: "critical", label: "High risk" },
    ],
    caption: "{attention_count} of {project_count} projects need attention",
  },
};
const gaugeData = (risk: number, attention: number) =>
  query([{ risk, attention_count: attention, project_count: 16 }], [
    { name: "risk", role: "measure" },
    { name: "attention_count", role: "measure" },
    { name: "project_count", role: "measure" },
  ]);

export const GaugeModerate: Story = { args: { component: GaugeWidget, spec: gauge, data: gaugeData(38, 4) } };
export const GaugeHigh: Story = { args: { component: GaugeWidget, spec: gauge, data: gaugeData(82, 10) } };
export const GaugeEmpty: Story = { args: { component: GaugeWidget, spec: gauge, data: empty } };
export const GaugeDark: Story = { args: { component: GaugeWidget, spec: gauge, data: gaugeData(63, 10), dark: true } };

const strip = {
  type: "stat.strip@1",
  title: "Assets by stage",
  encoding: { category: "status", value: "assets" },
  options: { order: ["Ordered", "Delivered", "Installed", "Commissioned", "Turned over"] },
};
const stripData = query(
  [
    { status: "Installed", assets: 18 },
    { status: "Ordered", assets: 7 },
    { status: "Delivered", assets: 11 },
    { status: "Turned over", assets: 4 },
  ],
  [{ name: "status", role: "dimension" }, { name: "assets", role: "measure" }],
);
export const StripByStage: Story = { args: { component: StatStripWidget, spec: strip, data: stripData, width: 720 } };
export const StripError: Story = { args: { component: StatStripWidget, spec: strip, data: failed, width: 720 } };

const health = {
  type: "chart.pie@1",
  title: "Project health",
  encoding: { category: "health", value: "projects" },
  options: {
    format: "integer",
    centerTotal: true,
    order: ["On budget, on schedule", "On budget, off schedule", "Over budget, on schedule", "Over budget, off schedule"],
  },
};
export const HealthDonut: Story = {
  args: {
    component: PieChartWidget,
    spec: health,
    data: query(
      [
        { health: "Over budget, off schedule", projects: 5 },
        { health: "On budget, on schedule", projects: 14 },
        { health: "Over budget, on schedule", projects: 8 },
        { health: "On budget, off schedule", projects: 11 },
      ],
      [{ name: "health", role: "dimension" }, { name: "projects", role: "measure" }],
    ),
  },
};
