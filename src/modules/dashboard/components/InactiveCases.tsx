import { Link } from "react-router-dom";

import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { describeTrackedCaseOperationalAge } from "@/lib/legal-date";
import type { TrackedCase } from "@/types/domain";

interface InactiveCasesProps {
  cases: TrackedCase[];
}

export function InactiveCases({ cases }: InactiveCasesProps) {
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Expedientes sin movimiento</CardTitle>
        <CardDescription>
          Causas que conviene revisar por falta de actividad reciente.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {cases.map((trackedCase) => (
          <div
            key={trackedCase.id}
            className="rounded-xl border border-border bg-surface-strong p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap gap-2">
                  <StatusBadge status={trackedCase.internalStatus} />
                  <PriorityBadge priority={trackedCase.priority} />
                </div>
                <h4 className="mt-3 text-lg">{trackedCase.caseNumber}</h4>
                <p className="mt-1 text-sm leading-6 text-muted">{trackedCase.caption}</p>
              </div>
              <p className="text-sm text-muted">
                Última referencia {describeTrackedCaseOperationalAge(trackedCase)}
              </p>
            </div>
            <Button asChild className="mt-4" variant="secondary" size="sm">
              <Link to={`/expedientes/${trackedCase.id}`}>Abrir expediente</Link>
            </Button>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
