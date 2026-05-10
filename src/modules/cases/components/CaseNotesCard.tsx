import { StickyNote } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/formatters";
import type { CaseNote } from "@/types/domain";

import { EmptyStateSection } from "./EmptyStateSection";

interface CaseNotesCardProps {
  notes: CaseNote[];
  summary?: string;
}

const toneMap = {
  estrategia: "primary",
  cliente: "warning",
  operativa: "neutral"
} as const;

export function CaseNotesCard({ notes, summary }: CaseNotesCardProps) {
  if (!notes.length && !summary) {
    return (
      <EmptyStateSection
        icon={StickyNote}
        title="Sin notas internas"
        description="La ficha puede alojar contexto estratégico, seguimiento con cliente y observaciones operativas."
      />
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Notas internas</CardTitle>
        <CardDescription>Memoria estratégica y contexto privado del expediente.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {summary ? (
          <div className="rounded-lg border border-border bg-surface-muted p-4">
            <Badge tone="primary">Sintesis operativa</Badge>
            <p className="mt-3 text-sm leading-7 text-muted">{summary}</p>
          </div>
        ) : null}
        {notes.map((note) => (
          <article
            key={note.id}
            className="rounded-lg border border-border bg-surface-strong p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-3">
                <Badge tone={toneMap[note.tone]}>{note.tone}</Badge>
                <div>
                  <h4 className="text-base">{note.title}</h4>
                  <p className="mt-2 text-sm leading-7 text-muted">{note.body}</p>
                </div>
              </div>
              <div className="text-right text-xs text-muted">
                <p>{note.author}</p>
                <p className="mt-1">{formatDateTime(note.createdAt)}</p>
              </div>
            </div>
          </article>
        ))}
      </CardContent>
    </Card>
  );
}
