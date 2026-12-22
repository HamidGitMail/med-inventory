"use client";

import { useCallback, useEffect, useRef, useState } from "react";

let mermaidReady: Promise<typeof import("mermaid")> | null = null;

function ensureMermaid() {
  if (!mermaidReady) {
    mermaidReady = import("mermaid").then((m) => {
      m.default.initialize({
        startOnLoad: false,
        theme: "neutral",
        fontFamily: "inherit",
        flowchart: { useMaxWidth: true },
      });
      return m;
    });
  }
  return mermaidReady;
}

let renderCounter = 0;

export function MermaidDiagram({
  chart,
  className,
  onNodeClick,
}: {
  chart: string;
  className?: string;
  onNodeClick?: (nodeId: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const id = `mermaid-${++renderCounter}`;

    ensureMermaid()
      .then((m) => m.default.render(id, chart))
      .then(({ svg: rendered }) => {
        if (!cancelled) {
          setSvg(rendered);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) setError(String(err));
      });

    return () => {
      cancelled = true;
    };
  }, [chart]);

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      if (!onNodeClick) return;
      const node = (e.target as HTMLElement).closest("[data-node-id]");
      if (node) onNodeClick(node.getAttribute("data-node-id")!);
    },
    [onNodeClick]
  );

  if (error) {
    return <p className="text-xs text-[var(--color-coral)]">Diagram error: {error}</p>;
  }

  return (
    <div
      ref={containerRef}
      className={className}
      onClick={handleClick}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
