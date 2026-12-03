import type { Meta, StoryObj } from "@storybook/react-vite";

import { resolveDatePreset } from "../src/logic/format";

import { FilterDateRangeWidget } from "../src/components/widgets/FilterDateRangeWidget";
import { FilterSelectWidget } from "../src/components/widgets/FilterSelectWidget";
import { failed, loading, query, varColumns, varRows, WidgetHarness } from "../src/components/widgets/fixtures";

const deskFilter = {
  type: "filter.select@1",
  param: "desk",
  data: { dataSource: "risk.var-by-desk", dimensions: ["desk"] },
  options: { label: "Desk", searchable: true, allLabel: "All desks" },
};
const rangeFilter = {
  type: "filter.dateRange@1",
  param: "date_range",
  options: { presets: ["last7d", "last30d", "ytd", "custom"] },
};

const meta: Meta<typeof WidgetHarness> = {
  title: "Dashboards/Widgets/Filters",
  component: WidgetHarness,
  parameters: { layout: "centered" },
  args: { width: 420 },
};
export default meta;
type Story = StoryObj<typeof WidgetHarness>;

/** `desk` is declared `multi: true` (risk-overview): checks toggle; "All desks" writes null. */
export const DeskMulti: Story = {
  args: { component: FilterSelectWidget, spec: deskFilter, data: query(varRows, varColumns), paramSpec: { type: "string", multi: true }, initialParams: { desk: null } },
};
export const DeskSingle: Story = {
  args: { component: FilterSelectWidget, spec: deskFilter, data: query(varRows, varColumns), initialParams: { desk: "rates" } },
};
export const StaticValues: Story = {
  args: {
    component: FilterSelectWidget,
    spec: { type: "filter.select@1", param: "region", options: { label: "Region", values: ["EMEA", "AMER", "APAC"], allLabel: "All regions" } },
  },
};
export const SelectLoading: Story = { args: { component: FilterSelectWidget, spec: deskFilter, data: loading } };
export const SelectError: Story = { args: { component: FilterSelectWidget, spec: deskFilter, data: failed } };
export const DateRange: Story = {
  args: { component: FilterDateRangeWidget, spec: rangeFilter, initialParams: { date_range: { ...resolveDatePreset("last30d"), preset: "last30d" } } },
};
export const DateRangeCustom: Story = {
  args: { component: FilterDateRangeWidget, spec: rangeFilter, initialParams: { date_range: { start: "2026-09-01", end: "2026-10-15", preset: "custom" } } },
};
export const Dark: Story = {
  args: { component: FilterDateRangeWidget, spec: rangeFilter, initialParams: { date_range: { ...resolveDatePreset("ytd"), preset: "ytd" } }, dark: true },
};
