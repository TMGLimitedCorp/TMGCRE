"use client";

import { useState, type ReactNode } from "react";

export default function DealTabs({
  tabs,
  initialLabel,
}: {
  tabs: { label: string; content: ReactNode }[];
  /** Lands on a specific tab (e.g. from ?tab=IC+Memo) instead of always defaulting to the first. */
  initialLabel?: string;
}) {
  const initialIndex = initialLabel ? Math.max(0, tabs.findIndex((t) => t.label === initialLabel)) : 0;
  const [active, setActive] = useState(initialIndex);

  return (
    <div>
      <div className="tab-bar">
        {tabs.map((tab, i) => (
          <button
            key={tab.label}
            onClick={() => setActive(i)}
            className={`tab-button${i === active ? " active" : ""}`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs[active].content}
    </div>
  );
}
