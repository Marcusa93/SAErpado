import { FilterBar } from "@/components/shared/FilterBar";
import { SearchInput } from "@/components/shared/SearchInput";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";

interface PendingMovementFiltersProps {
  search: string;
  setSearch: (value: string) => void;
  priority: string;
  setPriority: (value: string) => void;
  onlyNew: boolean;
  setOnlyNew: (value: boolean) => void;
  movementDateRange: string;
  setMovementDateRange: (value: string) => void;
  importedWindow: string;
  setImportedWindow: (value: string) => void;
}

export function PendingMovementFilters({
  search,
  setSearch,
  priority,
  setPriority,
  onlyNew,
  setOnlyNew,
  movementDateRange,
  setMovementDateRange,
  importedWindow,
  setImportedWindow
}: PendingMovementFiltersProps) {
  return (
    <FilterBar className="gap-4">
      <div className="grid w-full gap-3 xl:grid-cols-[1.35fr_0.8fr_0.8fr_0.8fr_auto]">
        <SearchInput
          placeholder="Filtrar por expediente, carátula, tribunal o actuación"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
          }}
        />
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
        <Select value={movementDateRange} onValueChange={setMovementDateRange}>
          <SelectTrigger>
            <SelectValue placeholder="Fecha de actuación" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toda fecha de actuación</SelectItem>
            <SelectItem value="today">Hoy</SelectItem>
            <SelectItem value="3d">Últimos 3 días</SelectItem>
            <SelectItem value="7d">Últimos 7 días</SelectItem>
            <SelectItem value="30d">Últimos 30 días</SelectItem>
          </SelectContent>
        </Select>
        <Select value={importedWindow} onValueChange={setImportedWindow}>
          <SelectTrigger>
            <SelectValue placeholder="Importadas recientemente" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toda importación</SelectItem>
            <SelectItem value="today">Importadas hoy</SelectItem>
            <SelectItem value="24h">Importadas en 24 h</SelectItem>
            <SelectItem value="72h">Importadas en 72 h</SelectItem>
            <SelectItem value="7d">Importadas en 7 días</SelectItem>
          </SelectContent>
        </Select>
        <Button
          variant={onlyNew ? "primary" : "outline"}
          className="w-full xl:w-auto"
          onClick={() => {
            setOnlyNew(!onlyNew);
          }}
        >
          {onlyNew ? "Solo nuevas activado" : "Solo nuevas"}
        </Button>
      </div>
    </FilterBar>
  );
}
