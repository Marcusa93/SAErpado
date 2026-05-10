import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function EmailRulesForm() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Reglas de mail</CardTitle>
        <CardDescription>Urgente, agrupado y silencioso para evitar ruido operativo.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-muted">
        <label className="flex items-center gap-3">
          <input defaultChecked type="checkbox" />
          Cédulas y providencias sensibles disparan aviso urgente.
        </label>
        <label className="flex items-center gap-3">
          <input defaultChecked type="checkbox" />
          El resto se agrupa en una ventana de resumen.
        </label>
        <label className="flex items-center gap-3">
          <input type="checkbox" />
          Generar tarea sugerida junto con el mail.
        </label>
      </CardContent>
    </Card>
  );
}
