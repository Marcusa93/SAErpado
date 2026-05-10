import { FilterBar } from "@/components/shared/FilterBar";
import { SearchInput } from "@/components/shared/SearchInput";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface CaseFiltersProps {
  search: string;
  onSearchChange: (value: string) => void;
  visibility: string;
  onVisibilityChange: (value: string) => void;
  priority: string;
  onPriorityChange: (value: string) => void;
}

export function CaseFilters({
  search,
  onSearchChange,
  visibility,
  onVisibilityChange,
  priority,
  onPriorityChange
}: CaseFiltersProps) {
  return (
    <FilterBar>
      <div className="grid flex-1 gap-2 md:grid-cols-[1.4fr_0.8fr_0.8fr]">
        <SearchInput
          placeholder="Buscar por número, carátula, juzgado o jurisdicción"
          value={search}
          className="h-10 rounded-xl"
          onChange={(event) => {
            onSearchChange(event.target.value);
          }}
        />
        <Select value={visibility} onValueChange={onVisibilityChange}>
          <SelectTrigger className="h-10 rounded-xl">
            <SelectValue placeholder="Circulación operativa" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="active">Activos</SelectItem>
            <SelectItem value="archived">Archivados</SelectItem>
            <SelectItem value="all">Todos</SelectItem>
          </SelectContent>
        </Select>
        <Select value={priority} onValueChange={onPriorityChange}>
          <SelectTrigger className="h-10 rounded-xl">
            <SelectValue placeholder="Prioridad" />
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
