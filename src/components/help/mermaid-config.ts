import type { MermaidConfig } from "mermaid";

/**
 * Mermaid sizes boxes by measuring text on a canvas, which silently ignores CSS
 * keywords such as "inherit" and measures with a small default font instead.
 * Always pass the page's resolved font family.
 */
export function mermaidConfig(fontFamily: string): MermaidConfig {
  return {
    startOnLoad: false,
    theme: "base",
    look: "classic",
    fontFamily,
    themeVariables: {
      fontFamily,
      fontSize: "14px",
      primaryColor: "#FFFFFF",
      primaryBorderColor: "#1A7A6E",
      primaryTextColor: "#1C2B35",
      lineColor: "#6B7F8C",
      textColor: "#1C2B35",
      clusterBkg: "#EBF1EB",
      clusterBorder: "#C3D5D0",
      titleColor: "#1B3A5C",
      edgeLabelBackground: "#FFFFFF",
    },
    flowchart: {
      useMaxWidth: true,
      curve: "basis",
      nodeSpacing: 36,
      rankSpacing: 52,
      padding: 14,
      wrappingWidth: 240,
    },
  };
}
