import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

import type { ExecutionChecklistItem } from "../lib/buildExecutionPlan";

export interface ExecutionAction {
  label: string;
  icon?: LucideIcon;
  href?: string;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "surface" | "outline" | "ghost";
}

interface ExecutionPanelProps {
  eyebrow?: string;
  title: string;
  description: string;
  checklist: ExecutionChecklistItem[];
  actions?: ExecutionAction[];
}

export function ExecutionPanel({
  eyebrow = "Modo ejecución",
  title,
  description,
  checklist,
  actions = []
}: ExecutionPanelProps) {
  const [showAllSteps, setShowAllSteps] = useState(false);
  const visibleChecklist = showAllSteps ? checklist : checklist.slice(0, 3);
  const hiddenStepsCount = Math.max(checklist.length - visibleChecklist.length, 0);

  return (
    <Card className="panel-surface border-border-strong shadow-[0_14px_34px_rgba(7,19,33,0.06)]">
      <CardContent className="space-y-3.5 px-4 py-4">
        <div className="space-y-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
            {eyebrow}
          </p>
          <h3 className="text-sm font-semibold text-foreground sm:text-base">{title}</h3>
          <p className="max-w-3xl text-sm leading-5 text-muted">{description}</p>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {visibleChecklist.map((item, index) => (
            <div
              key={item.id}
              className="flex items-start gap-2.5 rounded-lg border border-border bg-surface-strong px-3 py-2.5"
            >
              <div className="mt-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                {index + 1}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium leading-5 text-foreground">{item.label}</p>
              </div>
            </div>
          ))}
        </div>

        {hiddenStepsCount > 0 ? (
          <div className="flex justify-start">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setShowAllSteps((currentValue) => !currentValue);
              }}
              className="h-auto min-h-8 px-2 py-1 text-xs"
            >
              {showAllSteps ? "Ocultar checklist completo" : `Ver ${hiddenStepsCount} paso${hiddenStepsCount === 1 ? "" : "s"} más`}
            </Button>
          </div>
        ) : null}

        {actions.length ? (
          <div className="flex flex-wrap gap-2">
            {actions.map((action) => {
              const Icon = action.icon ?? ChevronRight;

              if (action.href) {
                return (
                  <Button
                    key={action.label}
                    asChild
                    variant={action.variant ?? "surface"}
                    size="sm"
                    className="h-auto min-h-8 whitespace-normal px-3 py-1.5 text-left text-sm leading-5 sm:text-center"
                  >
                    <Link to={action.href}>
                      <Icon className="h-4 w-4" />
                      {action.label}
                    </Link>
                  </Button>
                );
              }

              return (
                <Button
                  key={action.label}
                  variant={action.variant ?? "surface"}
                  size="sm"
                  onClick={action.onClick}
                  className="h-auto min-h-8 whitespace-normal px-3 py-1.5 text-left text-sm leading-5 sm:text-center"
                >
                  <Icon className="h-4 w-4" />
                  {action.label}
                </Button>
              );
            })}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
