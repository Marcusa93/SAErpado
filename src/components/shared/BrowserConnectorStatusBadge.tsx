import { useBrowserWorkerHealth } from "@/hooks/useBrowserWorkerHealth";

interface BrowserConnectorStatusBadgeProps {
  enabled?: boolean;
}

export function BrowserConnectorStatusBadge({
  enabled = true
}: BrowserConnectorStatusBadgeProps) {
  const { data, isLoading } = useBrowserWorkerHealth({ enabled });

  if (!enabled) {
    return null;
  }

  if (isLoading) {
    return (
      <span
        className="inline-flex h-2 w-2 rounded-full bg-muted"
        title="Verificando conector SAE"
      />
    );
  }

  if (data?.online) {
    return (
      <span
        className="inline-flex h-2 w-2 rounded-full bg-emerald-400"
        title="Conector SAE activo"
      />
    );
  }

  return (
    <span
      className="inline-flex h-2 w-2 rounded-full bg-red-400"
      title="Conector SAE inactivo"
    />
  );
}
