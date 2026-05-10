import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function SyncSettingsForm() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Sincronización</CardTitle>
        <CardDescription>Frecuencia, alcance y modo de conexión para SAE.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-2">
        <Input defaultValue="20" placeholder="Cada cuántos minutos" />
        <Select defaultValue="auto">
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="auto">Automático</SelectItem>
            <SelectItem value="request">Conexión directa</SelectItem>
            <SelectItem value="browser">Conector local</SelectItem>
          </SelectContent>
        </Select>
      </CardContent>
    </Card>
  );
}
