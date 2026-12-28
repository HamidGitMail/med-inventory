"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useRef } from "react";

export function GroupFilter({
  groups,
  activeGroup,
  basePath,
  preserveParams = [],
}: {
  groups: { id: string; name: string }[];
  activeGroup: string;
  basePath: string;
  preserveParams?: string[];
}) {
  const router = useRouter();
  const sp = useSearchParams();

  function navigate(groupId: string) {
    const params = new URLSearchParams();
    for (const key of preserveParams) {
      const val = sp.get(key);
      if (val) params.set(key, val);
    }
    if (groupId) params.set("group", groupId);
    const qs = params.toString();
    router.replace(qs ? `${basePath}?${qs}` : basePath);
  }

  return (
    <select
      value={activeGroup}
      onChange={(e) => navigate(e.target.value)}
      className="h-9 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-xs text-[var(--text)] focus:border-[var(--primary)] focus:outline-none"
    >
      <option value="">All groups</option>
      {groups.map((g) => (
        <option key={g.id} value={g.id}>
          {g.name}
        </option>
      ))}
    </select>
  );
}
