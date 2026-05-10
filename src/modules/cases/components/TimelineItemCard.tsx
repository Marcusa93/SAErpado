import { BellRing, FolderKanban, Paperclip } from "lucide-react";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  MOVEMENT_INTENT_LABELS,
  MOVEMENT_TYPE_LABELS,
  SUGGESTED_WORKFLOW_LABELS
} from "@/lib/movement-classification";
import { cn } from "@/lib/utils";
import type { TimelineItem, TimelineItemAction } from "@/types/domain";

import { getTimelineDateLabel } from "../lib/timelineDate";

interface TimelineItemCardProps {
  item: TimelineItem;
  isLast?: boolean;
  footer?: ReactNode;
  isHighlighted?: boolean;
}

const kindConfig = {
  movement: {
    label: "Movimiento",
    icon: FolderKanban,
    markerClass: "border-border-strong bg-surface-strong text-foreground",
    badgeTone: "neutral" as const,
    cardClass: "border-border"
  },
  notification: {
    label: "Notificación",
    icon: BellRing,
    markerClass: "border-warning/25 bg-warning/14 text-warning",
    badgeTone: "warning" as const,
    cardClass: "border-warning/18 shadow-[0_14px_40px_rgba(194,124,19,0.08)]"
  },
  document: {
    label: "Documento",
    icon: Paperclip,
    markerClass: "border-primary/25 bg-primary/14 text-primary",
    badgeTone: "primary" as const,
    cardClass: "border-primary/16 shadow-[0_14px_40px_rgba(15,92,166,0.08)]"
  }
};

function toReadableBlocks(value?: string) {
  if (typeof value !== "string") {
    return [];
  }

  const normalized = value
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!normalized) {
    return [];
  }

  const paragraphSource = normalized.includes("\n")
    ? normalized.split(/\n{2,}/)
    : normalized.split(/(?<=[\.:;])\s+(?=[A-ZÁÉÍÓÚÑ0-9])/);

  return paragraphSource
    .map((block) => block.trim())
    .filter(Boolean);
}

function resolveActionVariant(tone?: TimelineItemAction["tone"]) {
  if (tone === "success") {
    return "success" as const;
  }

  if (tone === "primary") {
    return "outline" as const;
  }

  return "ghost" as const;
}

function resolveStatusTone(badgeLabel?: string) {
  if (badgeLabel === "pendiente") {
    return "warning" as const;
  }

  return "neutral" as const;
}

export function TimelineItemCard({
  item,
  isLast = false,
  footer,
  isHighlighted = false
}: TimelineItemCardProps) {
  const config = kindConfig[item.kind];
  const Icon = config.icon;
  const readableSummaryBlocks = toReadableBlocks(item.summary);
  const isFocusItem = item.isAiFocus || item.highlightLevel === "hero";
  const highlightClassName =
    isFocusItem
      ? "border-primary/26 bg-[linear-gradient(180deg,rgba(15,92,166,0.09),transparent_58%)] shadow-[0_22px_48px_rgba(15,92,166,0.12)]"
      : item.highlightLevel === "new" || (item.kind === "movement" && item.isPendingReview)
        ? "border-warning/22 shadow-[0_14px_40px_rgba(194,124,19,0.08)]"
        : item.highlightLevel === "compact"
          ? "border-border-strong/75 bg-surface shadow-[0_12px_30px_rgba(7,19,33,0.06)]"
          : item.highlightLevel === "compressed"
            ? "border-border/70 bg-surface/95 shadow-none"
            : config.cardClass;
  const actionButtons =
    item.highlightLevel === "compressed"
      ? item.actions?.slice(0, 1)
      : item.highlightLevel === "compact"
        ? item.actions?.slice(0, 2)
        : item.actions?.slice(0, 3);
  const summaryMode =
    isFocusItem || item.highlightLevel === "standard"
      ? "full"
      : item.highlightLevel === "compact"
        ? "compact"
        : "compressed";
  const visibleMeta =
    item.highlightLevel === "compressed"
      ? item.meta.slice(0, 2)
      : item.highlightLevel === "compact"
        ? item.meta.slice(0, 3)
        : item.meta;
  const visibleTags =
    item.highlightLevel === "compressed"
      ? item.tags?.slice(0, 1)
      : item.highlightLevel === "compact"
        ? item.tags?.slice(0, 2)
        : item.tags;
  const badgeClassName = "px-2 py-0.5 text-[10px]";

  return (
    <div id={`timeline-item-${item.id}`} className="group relative scroll-mt-24 pl-11">
      {!isLast ? (
        <div className="absolute left-[0.95rem] top-10 h-[calc(100%-1.4rem)] w-px bg-gradient-to-b from-border via-border to-transparent" />
      ) : null}
      <div
        className={cn(
          "absolute left-0 top-4 flex h-8 w-8 items-center justify-center rounded-xl border shadow-[0_8px_22px_rgba(7,19,33,0.08)] transition-transform duration-200 group-hover:-translate-y-0.5",
          isFocusItem ? "border-primary/28 bg-primary text-primary-foreground" : config.markerClass
        )}
      >
        <Icon className="h-3.5 w-3.5" />
      </div>

      <Card
        className={cn(
          "interactive-elevate overflow-hidden transition-[box-shadow,border-color,background-color] duration-300",
          highlightClassName,
          isHighlighted &&
            "border-primary/40 bg-primary/8 shadow-[0_0_0_1px_rgba(15,92,166,0.15),0_22px_48px_rgba(15,92,166,0.14)]"
        )}
      >
        <CardContent className={cn("px-4 py-4", item.highlightLevel === "compressed" && "pb-3")}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone={config.badgeTone} className={badgeClassName}>
                  {config.label}
                </Badge>
                {item.badgeLabel ? (
                  <Badge tone={resolveStatusTone(item.badgeLabel)} className={badgeClassName}>
                    {item.badgeLabel}
                  </Badge>
                ) : null}
                {isFocusItem ? (
                  <Badge tone="primary" className={badgeClassName}>
                    Analizada por IA
                  </Badge>
                ) : null}
                {item.movementType ? (
                  <Badge
                    tone={isFocusItem || item.relevanceWeight === "high" ? "primary" : "neutral"}
                    className={badgeClassName}
                  >
                    {MOVEMENT_TYPE_LABELS[item.movementType]}
                  </Badge>
                ) : null}
                {item.movementIntent && item.relevanceWeight !== "low" ? (
                  <Badge tone="warning" className={badgeClassName}>
                    {MOVEMENT_INTENT_LABELS[item.movementIntent]}
                  </Badge>
                ) : null}
                {item.suggestedWorkflow && (isFocusItem || item.relevanceWeight === "high") ? (
                  <Badge tone="success" className={badgeClassName}>
                    {SUGGESTED_WORKFLOW_LABELS[item.suggestedWorkflow]}
                  </Badge>
                ) : null}
                {item.hasDocuments ? (
                  <Badge tone="neutral" className={badgeClassName}>
                    {item.documentsCount === 1 ? "Con PDF" : `${item.documentsCount} adjuntos`}
                  </Badge>
                ) : null}
                {item.notificationsCount ? (
                  <Badge tone="neutral" className={badgeClassName}>
                    {item.notificationsCount === 1
                      ? "1 notificación"
                      : `${item.notificationsCount} notificaciones`}
                  </Badge>
                ) : null}
                {visibleTags?.map((tag) => (
                  <Badge key={tag} tone="primary" className={badgeClassName}>
                    {tag}
                  </Badge>
                ))}
              </div>

              <div>
                <h4
                  className={cn(
                    "leading-5 text-foreground",
                    isFocusItem
                      ? "text-[1.12rem] sm:text-[1.18rem]"
                      : item.highlightLevel === "compact"
                        ? "text-[0.98rem]"
                        : item.highlightLevel === "compressed"
                          ? "text-[0.9rem]"
                          : "text-[1.02rem]"
                  )}
                >
                  {item.title}
                </h4>
                <p className="mt-1 text-xs text-muted sm:text-sm">
                  {getTimelineDateLabel(item)}
                </p>
              </div>
            </div>

            {actionButtons?.length ? (
              <div className="flex w-full flex-wrap gap-1.5 opacity-100 transition-opacity duration-200 md:w-auto md:justify-end md:opacity-70 md:group-hover:opacity-100">
                {actionButtons.map((action) => (
                  <Button
                    key={action.id}
                    variant={resolveActionVariant(action.tone)}
                    size="sm"
                    className="h-auto min-h-8 w-full px-3 py-1.5 text-xs sm:w-auto"
                    onClick={action.onClick}
                    disabled={action.disabled}
                  >
                    {action.label}
                  </Button>
                ))}
              </div>
            ) : null}
          </div>

          {readableSummaryBlocks.length ? (
            summaryMode === "compressed" ? (
              <p className="mt-3 max-w-4xl line-clamp-2 text-sm leading-5 text-muted">
                {readableSummaryBlocks.join(" ")}
              </p>
            ) : summaryMode === "compact" ? (
              <p className="mt-3 max-w-4xl line-clamp-2 text-sm leading-5 text-muted">
                {readableSummaryBlocks.join(" ")}
              </p>
            ) : (
              <div className="mt-3 max-w-4xl rounded-lg border border-border/70 bg-surface/60 px-3 py-2.5">
                <div className="max-h-[14rem] space-y-2 overflow-y-auto pr-2 text-sm leading-6 text-muted">
                  {readableSummaryBlocks.map((block, index) => (
                    <p key={`${item.id}-summary-${index}`} className="whitespace-pre-wrap">
                      {block}
                    </p>
                  ))}
                </div>
              </div>
            )
          ) : null}

          {item.detail ? (
            <div className="mt-3 rounded-lg border border-border bg-surface-muted px-3 py-2.5 text-sm leading-5 text-muted">
              {item.detail}
            </div>
          ) : null}

          {visibleMeta.length ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {visibleMeta.map((entry) => (
                <span
                  key={entry}
                  className="rounded-full bg-surface-muted px-2.5 py-0.5 text-[11px] text-muted"
                >
                  {entry}
                </span>
              ))}
              {visibleMeta.length < item.meta.length && item.highlightLevel !== "compressed" ? (
                <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-[11px] text-muted">
                  +{item.meta.length - visibleMeta.length} señales
                </span>
              ) : null}
            </div>
          ) : null}

          {footer}
        </CardContent>
      </Card>
    </div>
  );
}
