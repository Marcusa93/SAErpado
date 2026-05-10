import type { HTMLAttributes } from "react";

import { cn } from "@/lib/utils";

export function FilterBar({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "panel-surface flex flex-col gap-2.5 rounded-xl p-3 md:flex-row md:items-center md:justify-between",
        className
      )}
      {...props}
    />
  );
}
