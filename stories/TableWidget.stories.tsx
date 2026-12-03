import type { Meta, StoryObj } from "@storybook/react-vite";

import { empty, exposureColumns, exposureRows, failed, loading, query, varColumns, varRows, WidgetHarness } from "../src/components/widgets/fixtures";
import { TableWidget } from "../src/components/widgets/TableWidget";

const detail = {
  type: "table@1",
  title: "Ticker detail",
  options: { pageSize: 25, export: true, columns: ["ticker", "desk", "mv_usd", "qty"] },
};

const meta: Meta<typeof WidgetHarness> = {
  title: "Dashboards/Widgets/Table",
  component: WidgetHarness,
  parameters: { layout: "centered" },
  args: { component: TableWidget, width: 720 },
};
export default meta;
type Story = StoryObj<typeof WidgetHarness>;

export const ExposureDetail: Story = { args: { spec: detail, data: query(exposureRows, exposureColumns) } };
/** 90 rows, 25 per page; rows are clickable and write `column.desk` into a param. */
export const PaginatedSelectable: Story = {
  args: {
    spec: {
      type: "table@1",
      title: "VaR by desk",
      options: { pageSize: 25, export: true },
      interactions: [{ event: "select" as const, set: { param: "desk", from: "column.desk" }, toggle: true }],
    },
    data: query(varRows, varColumns, { truncated: true }),
  },
};
export const Loading: Story = { args: { spec: detail, data: loading } };
export const Empty: Story = { args: { spec: detail, data: empty } };
export const Error: Story = { args: { spec: detail, data: failed } };
export const Dark: Story = { args: { spec: detail, data: query(exposureRows, exposureColumns), dark: true } };
