import type { Preview } from "@storybook/react-vite";
import "./preview.css";

const preview: Preview = {
  globalTypes: {
    theme: {
      description: "Carbon theme",
      toolbar: { title: "Theme", icon: "contrast", items: ["light", "dark"], dynamicTitle: true },
    },
  },
  initialGlobals: { theme: "light" },
  decorators: [
    (Story, ctx) => {
      const dark = ctx.globals.theme === "dark";
      document.documentElement.classList.toggle("dark", dark);
      return <Story />;
    },
  ],
  parameters: { layout: "padded", a11y: { test: "todo" } },
};
export default preview;
