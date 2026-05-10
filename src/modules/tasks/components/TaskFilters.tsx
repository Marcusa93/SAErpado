import { FilterBar } from "@/components/shared/FilterBar";

interface TaskFiltersProps {
  summary: string;
}

export function TaskFilters({ summary }: TaskFiltersProps) {
  return (
    <FilterBar>
      <p className="text-sm text-muted">{summary}</p>
    </FilterBar>
  );
}
