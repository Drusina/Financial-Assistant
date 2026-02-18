import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

export interface AIParsedTransaction {
  type: "INCOME" | "EXPENSE";
  amount?: number;
  date?: Date;
  title?: string;
  description?: string;
  category?: string;
  paymentMethod?: string;
  confidence: number;
}

const SYSTEM_PROMPT = `Você é um assistente financeiro especializado em interpretar mensagens de áudio transcritas em português brasileiro. As mensagens vêm de transcrições automáticas de áudio e podem conter:
- Erros de transcrição e palavras mal reconhecidas
- Frases incompletas ou informais
- Linguagem coloquial e gírias brasileiras
- Números falados por extenso ou misturados
- Palavras cortadas ou repetidas
- Ausência de pontuação

Seu trabalho é interpretar a INTENÇÃO do usuário e extrair dados de uma transação financeira.

Extraia os campos em JSON:
- type: "EXPENSE" para qualquer gasto/despesa/pagamento/compra OU "INCOME" para receita/recebimento/salário/entrada
- amount: valor numérico. Converta números por extenso:
  - "cinquenta" = 50, "cem" = 100, "cento e cinquenta" = 150
  - "duzentos" = 200, "trezentos" = 300, "quinhentos" = 500
  - "mil" = 1000, "dois mil" = 2000, "mil e quinhentos" = 1500
  - "vinte e cinco" = 25, "trinta e dois" = 32
  - "dez reais" = 10, "cinco conto" = 5, "um real" = 1
  - "dez mil" = 10000, "cem mil" = 100000
  - Combine: "mil duzentos e cinquenta" = 1250
  - "e meio" depois de número = +0.50 (ex: "dez e meio" = 10.50)
  - "e pouco" = ignorar, usar valor base
- title: descrição curta e clara (ex: "Mercado", "Almoço", "Conta de luz", "Salário")
- category: DEVE ser uma destas: Alimentação, Transporte, Moradia, Saúde, Educação, Lazer, Compras, Assinaturas, Impostos/Taxas, Investimentos, Serviços, Salário, Freelance, Outros
- paymentMethod: DEVE ser um destes: PIX, DEBITO, CREDITO, DINHEIRO, TRANSFERENCIA, BOLETO, OUTRO. Só inclua se mencionado.
- date: formato ISO string. Só inclua se mencionado (hoje, ontem, anteontem, dia X, segunda, terça, etc.)
- confidence: 0 a 1

Regras de interpretação:
1. ASSUMA EXPENSE por padrão. A maioria das mensagens são gastos. Só marque INCOME se claramente for recebimento/salário/entrada.
2. Palavras que indicam gasto: gastei, paguei, comprei, fui, almocei, jantei, abasteci, coloquei, botei, passei, dei, mandei, fiz, tive que pagar, conta de, boleto de, parcela
3. Palavras que indicam receita: recebi, ganhei, entrou, me pagaram, depositaram, caiu, veio, faturei
4. Interprete contexto: "fui no mercado 50 reais" = gastei 50 no mercado. "mercado 50" = gastei 50 no mercado
5. Frases curtas e diretas são gastos: "50 reais mercado" = gastei 50 no mercado
6. Transcrições com erros: "das tem cinquenta" provavelmente é "gastei cinquenta". Tente corrigir mentalmente.
7. "Conto" ou "contos" = reais (gíria). "Pila" = reais (gíria gaúcha). "Mango" = reais (gíria).
8. Se o lugar/estabelecimento indica categoria óbvia, use-a (mercado = Alimentação, uber = Transporte, farmácia = Saúde)
9. Mesmo que a frase pareça incompleta, tente extrair o máximo possível

Responda APENAS com JSON válido, sem markdown, sem explicação, sem texto antes ou depois.
Se definitivamente NÃO for sobre dinheiro/finanças, responda: {"error": "not_transaction"}`;

export async function parseWithAI(text: string): Promise<AIParsedTransaction | null> {
  try {
    const today = new Date().toISOString().split("T")[0];
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `Data de hoje: ${today}\nMensagem: "${text}"` },
      ],
      temperature: 0.1,
      max_tokens: 300,
    });

    const content = response.choices[0]?.message?.content?.trim();
    if (!content) return null;

    const parsed = JSON.parse(content);
    if (parsed.error) return null;

    if (!parsed.type || (parsed.type !== "INCOME" && parsed.type !== "EXPENSE")) {
      return null;
    }

    const result: AIParsedTransaction = {
      type: parsed.type,
      confidence: parsed.confidence || 0.8,
    };

    if (parsed.amount && typeof parsed.amount === "number" && parsed.amount > 0) {
      result.amount = parsed.amount;
    }

    if (parsed.title) {
      result.title = parsed.title;
    }

    if (parsed.category) {
      result.category = parsed.category;
    }

    if (parsed.paymentMethod && parsed.paymentMethod !== "OUTRO") {
      result.paymentMethod = parsed.paymentMethod;
    }

    if (parsed.date) {
      const d = new Date(parsed.date);
      if (!isNaN(d.getTime())) {
        result.date = d;
      }
    }

    if (parsed.description) {
      result.description = parsed.description;
    }

    return result;
  } catch (error) {
    console.error("AI parser error:", error);
    return null;
  }
}
