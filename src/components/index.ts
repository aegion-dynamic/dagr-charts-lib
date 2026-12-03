export * from "./contract";
export type * from "./dashboard-spec";
export * from "./widgets";
export { createWidgetRegistry, registerChartWidgets, chartComponent, CHART_COMPONENTS, UNKNOWN_WIDGET_TYPE } from "./registry";
export { StaticWidget, resolveTemplate, type StaticWidgetProps } from "./StaticWidget";
export { DagrChart, specToWidget, type DagrChartProps } from "./DagrChart";
