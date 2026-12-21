"use client";

import { Children, useCallback, useEffect, useRef, useState } from "react";

import { Card, CardBody } from "./card";

const DEFAULT_PAGE_SIZE = 15;

function useInfiniteScroll(total: number, pageSize: number) {
  const [visible, setVisible] = useState(pageSize);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const loadMore = useCallback(() => {
    setVisible((v) => Math.min(v + pageSize, total));
  }, [total, pageSize]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) loadMore(); },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadMore]);

  useEffect(() => { setVisible(pageSize); }, [total, pageSize]);

  return { visible, sentinelRef };
}

export function ScrollableTable({
  header,
  head,
  children,
  total,
  empty,
  pageSize = DEFAULT_PAGE_SIZE,
  className,
  tableClassName = "w-full text-sm",
  "data-guide": dataGuide,
}: {
  header?: React.ReactNode;
  head: React.ReactNode;
  children: React.ReactNode;
  total: number;
  empty?: React.ReactNode;
  pageSize?: number;
  className?: string;
  tableClassName?: string;
  "data-guide"?: string;
}) {
  const { visible, sentinelRef } = useInfiniteScroll(total, pageSize);

  if (total === 0) {
    return (
      <Card className={className} data-guide={dataGuide}>
        {header}
        <CardBody>{empty ?? <p className="py-8 text-center text-sm text-[var(--text-muted)]">No records.</p>}</CardBody>
      </Card>
    );
  }

  const allRows = Children.toArray(children);
  const visibleRows = allRows.slice(0, visible);

  return (
    <Card className={className} data-guide={dataGuide}>
      {header}
      <div className="max-h-[calc(100vh-220px)] overflow-y-auto overflow-x-auto">
        <table className={tableClassName}>
          <thead className="sticky top-0 z-10">
            {head}
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {visibleRows}
          </tbody>
        </table>
        {visible < total && (
          <div ref={sentinelRef} className="py-4 text-center text-xs text-[var(--text-muted)]">
            Loading more…
          </div>
        )}
      </div>
    </Card>
  );
}

export function InfiniteScrollArea({
  children,
  total,
  empty,
  pageSize = DEFAULT_PAGE_SIZE,
  className,
}: {
  children: React.ReactNode;
  total: number;
  empty?: React.ReactNode;
  pageSize?: number;
  className?: string;
}) {
  const { visible, sentinelRef } = useInfiniteScroll(total, pageSize);

  if (total === 0 && empty) return <>{empty}</>;

  const all = Children.toArray(children);
  const visibleItems = all.slice(0, visible);

  return (
    <div className={className} style={{ maxHeight: "calc(100vh - 220px)", overflowY: "auto" }}>
      {visibleItems}
      {visible < total && (
        <div ref={sentinelRef} className="py-4 text-center text-xs text-[var(--text-muted)]">
          Loading more…
        </div>
      )}
    </div>
  );
}
