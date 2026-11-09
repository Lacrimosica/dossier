import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";

/** A card in the Skills & languages section: title, "{n} added", content. */
export function ChipCard({
  title,
  count,
  optional = false,
  children,
}: {
  title: string;
  count: number;
  /** Doesn't count towards Profile strength (#216). */
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <Card className="flex flex-col gap-4 px-7 py-6">
      <div className="flex items-baseline justify-between">
        <h3 className="text-lead font-medium">
          {title}
          {optional && <span className="font-normal text-muted"> (optional)</span>}
        </h3>
        <span className="text-meta text-muted">{count} added</span>
      </div>
      {children}
    </Card>
  );
}
