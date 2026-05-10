import { Building2, Landmark, Scale, UserRound } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { CaseParty } from "@/types/domain";

interface CasePartiesCardProps {
  parties: CaseParty[];
}

export function CasePartiesCard({ parties }: CasePartiesCardProps) {
  const roleIcon = (role: string) => {
    const normalizedRole = role.toLowerCase();

    if (normalizedRole.includes("actor")) {
      return UserRound;
    }

    if (normalizedRole.includes("demandado")) {
      return Building2;
    }

    if (normalizedRole.includes("letrado")) {
      return Scale;
    }

    return Landmark;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Partes</CardTitle>
        <CardDescription>Relaciones clave del expediente y sus intervinientes.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {parties.map((party) => (
          <div key={party.id} className="rounded-lg border border-border bg-surface-strong p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-surface-muted text-primary">
                {(() => {
                  const Icon = roleIcon(party.role);
                  return <Icon className="h-4 w-4" />;
                })()}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
                  {party.role}
                </p>
                <h4 className="mt-2 text-base">{party.name}</h4>
                {party.documentId ? (
                  <p className="mt-1 text-sm text-muted">{party.documentId}</p>
                ) : null}
                {Object.keys(party.extraData).length ? (
                  <p className="mt-2 text-xs text-muted">
                    {Object.entries(party.extraData)
                      .map(([key, value]) => `${key}: ${String(value)}`)
                      .join(" · ")}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
