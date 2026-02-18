import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Save } from "lucide-react";
import { useState, useEffect } from "react";
import { DEFAULT_CATEGORIES, type UserSettings } from "@shared/schema";

const TIMEZONES = [
  "America/Cuiaba",
  "America/Sao_Paulo",
  "America/Manaus",
  "America/Belem",
  "America/Fortaleza",
  "America/Recife",
  "America/Bahia",
  "America/Campo_Grande",
  "America/Porto_Velho",
  "America/Boa_Vista",
  "America/Rio_Branco",
  "America/Noronha",
];

export default function SettingsPage() {
  const { toast } = useToast();
  const { data: settings, isLoading } = useQuery<UserSettings>({
    queryKey: ["/api/settings"],
  });

  const [timezone, setTimezone] = useState("America/Cuiaba");
  const [defaultCategory, setDefaultCategory] = useState("Outros");

  useEffect(() => {
    if (settings) {
      setTimezone(settings.timezone);
      setDefaultCategory(settings.defaultCategory || "Outros");
    }
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("PUT", "/api/settings", {
        timezone,
        defaultCategory,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/settings"] });
      toast({ title: "Configurações salvas" });
    },
    onError: () => {
      toast({ title: "Erro ao salvar", variant: "destructive" });
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-lg">
        <Skeleton className="h-6 w-40" />
        <Card className="p-5">
          <Skeleton className="h-32 w-full" />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-lg">
      <div>
        <h1 className="text-xl font-bold" data-testid="text-page-title">
          Configurações
        </h1>
        <p className="text-sm text-muted-foreground">
          Preferências do sistema
        </p>
      </div>

      <Card className="p-5 space-y-5">
        <div className="space-y-2">
          <label className="text-sm font-medium">Fuso horário</label>
          <Select value={timezone} onValueChange={setTimezone}>
            <SelectTrigger data-testid="select-timezone">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TIMEZONES.map((tz) => (
                <SelectItem key={tz} value={tz}>
                  {tz.replace("America/", "").replace(/_/g, " ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Usado para interpretar datas nas mensagens do WhatsApp
          </p>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">
            Categoria padrão
          </label>
          <Select value={defaultCategory} onValueChange={setDefaultCategory}>
            <SelectTrigger data-testid="select-default-category">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DEFAULT_CATEGORIES.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Quando o sistema não conseguir identificar a categoria
          </p>
        </div>

        <Button
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending}
          className="w-full"
          data-testid="button-save-settings"
        >
          <Save className="h-4 w-4 mr-1" />
          {saveMutation.isPending ? "Salvando..." : "Salvar"}
        </Button>
      </Card>
    </div>
  );
}
