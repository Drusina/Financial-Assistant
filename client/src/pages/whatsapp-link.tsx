import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  Copy,
  RefreshCw,
  CheckCircle2,
  Smartphone,
  Link2,
  Unlink,
} from "lucide-react";
import { SiWhatsapp } from "react-icons/si";
import type { WhatsappLink } from "@shared/schema";

interface LinkStatus {
  linked: boolean;
  link?: WhatsappLink;
  pairingCode?: string;
  pairingExpiresAt?: string;
}

export default function WhatsAppLinkPage() {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const { data, isLoading } = useQuery<LinkStatus>({
    queryKey: ["/api/whatsapp/status"],
  });

  const generateCodeMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/whatsapp/generate-code");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/whatsapp/status"] });
      toast({ title: "Código gerado com sucesso" });
    },
    onError: () => {
      toast({ title: "Erro ao gerar código", variant: "destructive" });
    },
  });

  const unlinkMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/whatsapp/unlink");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/whatsapp/status"] });
      toast({ title: "WhatsApp desvinculado" });
    },
  });

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(`VINCULAR ${code}`);
    setCopied(true);
    toast({ title: "Copiado!" });
    setTimeout(() => setCopied(false), 2000);
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-40" />
        <Card className="p-6">
          <Skeleton className="h-32 w-full" />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-lg">
      <div>
        <h1 className="text-xl font-bold" data-testid="text-page-title">
          Vincular WhatsApp
        </h1>
        <p className="text-sm text-muted-foreground">
          Conecte seu WhatsApp para registrar transações por mensagem
        </p>
      </div>

      {data?.linked ? (
        <Card className="p-5">
          <div className="flex items-center gap-3 mb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/10">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <p className="font-semibold text-sm" data-testid="text-linked-status">
                WhatsApp vinculado
              </p>
              <p className="text-xs text-muted-foreground">
                Número: {data.link?.phoneNumber}
              </p>
            </div>
          </div>
          <p className="text-sm text-muted-foreground mb-4">
            Você já pode enviar mensagens como "Gastei 50 no mercado" para
            registrar transações automaticamente.
          </p>
          <Button
            variant="outline"
            onClick={() => unlinkMutation.mutate()}
            disabled={unlinkMutation.isPending}
            data-testid="button-unlink"
          >
            <Unlink className="h-4 w-4 mr-1" />
            Desvincular
          </Button>
        </Card>
      ) : (
        <>
          <Card className="p-5">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary/10">
                <SiWhatsapp className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="font-semibold text-sm">Como vincular</p>
                <p className="text-xs text-muted-foreground">
                  3 passos simples
                </p>
              </div>
            </div>
            <ol className="space-y-3 text-sm">
              <li className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                  1
                </span>
                <span>Clique no botão abaixo para gerar um código</span>
              </li>
              <li className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                  2
                </span>
                <span>
                  Envie a mensagem{" "}
                  <code className="bg-muted px-1 rounded text-xs">
                    VINCULAR [código]
                  </code>{" "}
                  para o bot no WhatsApp
                </span>
              </li>
              <li className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                  3
                </span>
                <span>Pronto! Comece a registrar transações</span>
              </li>
            </ol>
          </Card>

          {data?.pairingCode ? (
            <Card className="p-5">
              <p className="text-sm text-muted-foreground mb-3">
                Seu código de pareamento:
              </p>
              <div className="flex items-center justify-center gap-3 mb-3">
                <div
                  className="text-3xl font-mono font-bold tracking-[0.3em] text-primary"
                  data-testid="text-pairing-code"
                >
                  {data.pairingCode}
                </div>
              </div>
              <p className="text-xs text-muted-foreground text-center mb-4">
                Envie no WhatsApp:{" "}
                <strong>VINCULAR {data.pairingCode}</strong>
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => handleCopyCode(data.pairingCode!)}
                  data-testid="button-copy-code"
                >
                  {copied ? (
                    <CheckCircle2 className="h-4 w-4 mr-1" />
                  ) : (
                    <Copy className="h-4 w-4 mr-1" />
                  )}
                  {copied ? "Copiado" : "Copiar mensagem"}
                </Button>
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => generateCodeMutation.mutate()}
                  disabled={generateCodeMutation.isPending}
                  data-testid="button-new-code"
                >
                  <RefreshCw className="h-4 w-4 mr-1" />
                  Novo código
                </Button>
              </div>
              {data.pairingExpiresAt && (
                <p className="text-[10px] text-muted-foreground text-center mt-2">
                  Expira em 10 minutos
                </p>
              )}
            </Card>
          ) : (
            <Button
              onClick={() => generateCodeMutation.mutate()}
              disabled={generateCodeMutation.isPending}
              className="w-full"
              data-testid="button-generate-code"
            >
              <Link2 className="h-4 w-4 mr-1" />
              {generateCodeMutation.isPending
                ? "Gerando..."
                : "Gerar código de pareamento"}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
