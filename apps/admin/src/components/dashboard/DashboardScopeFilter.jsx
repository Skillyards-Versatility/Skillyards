"use client";

import { useRouter, useSearchParams } from "next/navigation";

const SCOPES = [
  { key: "ongoing", label: "Ongoing Batches" },
  { key: "all", label: "Ongoing + Completed" },
  { key: "completed", label: "Completed Only" },
];

export function DashboardScopeFilter({ scope = "ongoing" }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const handleSelect = (nextScope) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("scope", nextScope);
    params.set("latestPage", "1");
    router.push(`/dashboard?${params.toString()}`, { scroll: false });
  };

  return (
    <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-muted border border-border">
      {SCOPES.map((item) => {
        const active = scope === item.key;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => handleSelect(item.key)}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              active
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
