/**
 * A widget registry, and `registerChartWidgets` to fill one with every component this package
 * ships, keyed by widget type (`chart.flow@1`, …) as catalogue.json lists them. Apps add their own
 * widgets (markdown, containers, pins, …) to the same registry.
 */
import { catalogue } from "../widgets/catalogue";
import type { WidgetComponent, WidgetDefinition, WidgetRegistry } from "./contract";
import * as widgets from "./widgets";

export const UNKNOWN_WIDGET_TYPE = "widget.unknown@1";

class Registry implements WidgetRegistry {
  private defs = new Map<string, WidgetDefinition>();

  register(def: WidgetDefinition): void {
    this.defs.set(def.type, def);
  }

  resolve(type: string): WidgetDefinition | undefined {
    return this.defs.get(type);
  }

  list(): WidgetDefinition[] {
    return [...this.defs.values()];
  }
}

export function createWidgetRegistry(): WidgetRegistry {
  return new Registry();
}

/** Component name (catalogue.json `component`) → component. */
export const CHART_COMPONENTS: Record<string, WidgetComponent> = Object.fromEntries(
  Object.entries(widgets).filter(([name]) => name.endsWith("Widget")),
) as Record<string, WidgetComponent>;

/** The component for a widget type, when this package ships one. */
export function chartComponent(type: string): WidgetComponent | undefined {
  const entry = catalogue.widgets.find((w) => w.type === type || w.family === type);
  return entry?.component ? CHART_COMPONENTS[entry.component] : undefined;
}

/** Registers every widget type in the catalogue that has a component here. Returns the types registered. */
export function registerChartWidgets(registry: WidgetRegistry): string[] {
  const done: string[] = [];
  for (const w of catalogue.widgets) {
    const component = w.component ? CHART_COMPONENTS[w.component] : undefined;
    if (!component) continue;
    registry.register({
      type: w.type,
      component,
      label: w.label,
      usesData: w.usesData ?? false,
      ...(w.validation.filter ? { isFilter: true } : {}),
    });
    done.push(w.type);
  }
  return done;
}
