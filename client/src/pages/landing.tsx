import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  ArrowRight,
  BarChart3,
  MessageSquare,
  Shield,
  Smartphone,
} from "lucide-react";
import { SiWhatsapp } from "react-icons/si";

export default function Landing() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <nav className="sticky top-0 z-50 border-b bg-background/80 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary">
              <SiWhatsapp className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="font-semibold text-sm">Financeiro WhatsApp</span>
          </div>
          <a href="/api/login">
            <Button data-testid="button-login">
              Entrar
              <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          </a>
        </div>
      </nav>

      <main className="flex-1 flex flex-col items-center justify-center px-4 py-16 sm:py-24">
        <div className="max-w-3xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-4 py-1.5 text-sm text-primary font-medium">
            <SiWhatsapp className="h-4 w-4" />
            Controle financeiro via WhatsApp
          </div>

          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-tight">
            Suas finanças no
            <span className="text-primary"> WhatsApp</span>
          </h1>

          <p className="text-muted-foreground text-base sm:text-lg max-w-xl mx-auto leading-relaxed">
            Registre receitas e despesas enviando mensagens simples no WhatsApp.
            Acompanhe tudo pelo painel web, a qualquer hora, de qualquer lugar.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <a href="/api/login">
              <Button size="lg" data-testid="button-get-started">
                Começar agora
                <ArrowRight className="ml-1 h-4 w-4" />
              </Button>
            </a>
          </div>
        </div>

        <div className="max-w-4xl mx-auto mt-16 sm:mt-24 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <FeatureCard
            icon={<MessageSquare className="h-5 w-5" />}
            title="Mensagens simples"
            description='Envie "Gastei 50 no mercado" e o bot registra automaticamente.'
          />
          <FeatureCard
            icon={<BarChart3 className="h-5 w-5" />}
            title="Painel completo"
            description="Veja saldo, gastos por categoria e histórico de transações."
          />
          <FeatureCard
            icon={<Smartphone className="h-5 w-5" />}
            title="Mobile-friendly"
            description="Acesse de qualquer dispositivo, otimizado para celular."
          />
          <FeatureCard
            icon={<Shield className="h-5 w-5" />}
            title="Seguro"
            description="Seus dados são privados e protegidos com autenticação."
          />
        </div>

        <div className="mt-16 max-w-lg mx-auto">
          <Card className="p-5 bg-card">
            <p className="text-sm font-medium mb-3 text-muted-foreground">
              Exemplo de conversa
            </p>
            <div className="space-y-3">
              <ChatBubble from="user" text="Gastei 50 no mercado" />
              <ChatBubble
                from="bot"
                text="Forma de pagamento? (PIX/Débito/Crédito/Dinheiro)"
              />
              <ChatBubble from="user" text="Crédito" />
              <ChatBubble
                from="bot"
                text="Salvei: R$ 50, Mercado, hoje, Crédito, Alimentação."
              />
            </div>
          </Card>
        </div>
      </main>

      <footer className="border-t py-6">
        <p className="text-center text-xs text-muted-foreground">
          Financeiro WhatsApp &copy; {new Date().getFullYear()}
        </p>
      </footer>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <Card className="p-4 hover-elevate">
      <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary/10 text-primary mb-3">
        {icon}
      </div>
      <h3 className="font-semibold text-sm mb-1">{title}</h3>
      <p className="text-xs text-muted-foreground leading-relaxed">
        {description}
      </p>
    </Card>
  );
}

function ChatBubble({ from, text }: { from: "user" | "bot"; text: string }) {
  const isUser = from === "user";
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`rounded-lg px-3 py-2 text-sm max-w-[80%] ${
          isUser
            ? "bg-primary text-primary-foreground"
            : "bg-muted text-foreground"
        }`}
      >
        {text}
      </div>
    </div>
  );
}
