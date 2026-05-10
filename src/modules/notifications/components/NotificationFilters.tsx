import { FilterBar } from "@/components/shared/FilterBar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface NotificationFiltersProps {
  reviewStatus: string;
  setReviewStatus: (value: string) => void;
  priority: string;
  setPriority: (value: string) => void;
}

export function NotificationFilters({
  reviewStatus,
  setReviewStatus,
  priority,
  setPriority
}: NotificationFiltersProps) {
  return (
    <FilterBar>
      <div className="grid w-full gap-3 md:grid-cols-2">
        <Select value={reviewStatus} onValueChange={setReviewStatus}>
          <SelectTrigger>
            <SelectValue placeholder="Estado de revisión" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas</SelectItem>
            <SelectItem value="pendiente">Pendientes</SelectItem>
            <SelectItem value="en_revision">En revisión</SelectItem>
            <SelectItem value="revisada">Revisadas</SelectItem>
            <SelectItem value="descartada">Descartadas</SelectItem>
          </SelectContent>
        </Select>
        <Select value={priority} onValueChange={setPriority}>
          <SelectTrigger>
            <SelectValue placeholder="Prioridad del expediente" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas las prioridades</SelectItem>
            <SelectItem value="baja">Baja</SelectItem>
            <SelectItem value="media">Media</SelectItem>
            <SelectItem value="alta">Alta</SelectItem>
            <SelectItem value="critica">Crítica</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </FilterBar>
  );
}
