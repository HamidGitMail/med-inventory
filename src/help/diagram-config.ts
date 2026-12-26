import type { MermaidConfig } from "mermaid";

// A concrete system font stack: Mermaid sizes each box by measuring its label,
// so "inherit" (a different font at measure and display time) makes text spill.
const fontFamily = '"Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif';

export const mermaidConfig: MermaidConfig = {
  startOnLoad: false,
  theme: "base",
  fontFamily,
  themeVariables: {
    fontFamily,
    fontSize: "14px",
    primaryColor: "#FFFFFF",
    primaryBorderColor: "#1A7A6E",
    primaryTextColor: "#1C2B35",
    lineColor: "#6B7F8C",
    clusterBkg: "#F3F8F7",
    clusterBorder: "#C9DCD8",
    titleColor: "#1B3A5C",
    edgeLabelBackground: "#FFFFFF",
  },
  flowchart: {
    useMaxWidth: true,
    curve: "basis",
    nodeSpacing: 40,
    rankSpacing: 60,
    padding: 16,
    subGraphTitleMargin: { top: 6, bottom: 10 },
  },
};
