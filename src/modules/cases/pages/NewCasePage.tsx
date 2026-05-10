import { Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export function NewCasePage() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Carga inicial</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <Input placeholder="Número de expediente" />
          <Input placeholder="Carátula" />
          <Input placeholder="Tribunal" />
          <Input placeholder="Jurisdicción" />
          <Textarea className="md:col-span-2" placeholder="Notas internas de alta" />
          <div className="md:col-span-2">
            <Button>
              <Save className="h-4 w-4" />
              Guardar expediente
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
