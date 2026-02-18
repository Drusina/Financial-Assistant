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

const SYSTEM_PROMPT = `Você é um assistente financeiro que extrai dados de transações a partir de mensagens em português brasileiro (faladas ou escritas).

Analise a mensagem e extraia os seguintes campos em JSON:
- type: "EXPENSE" para gastos/despesas ou "INCOME" para receitas/entradas
- amount: valor numérico (ex: 50.00). Interprete "cinquenta" como 50, "cem" como 100, "duzentos" como 200, etc.
- title: descrição curta da transação (ex: "Mercado", "Almoço", "Salário")
- category: uma das categorias: Alimentação, Transporte, Moradia, Saúde, Educação, Lazer, Compras, Assinaturas, Impostos/Taxas, Investimentos, Serviços, Salário, Freelance, Outros
- paymentMethod: um de: PIX, DEBITO, CREDITO, DINHEIRO, TRANSFERENCIA, BOLETO, OUTRO
- date: se mencionado (hoje, ontem, dia X), formato ISO string. Se não mencionado, não inclua.
- confidence: de 0 a 1, quão confiante você está na interpretação

Regras importantes:
- Se a pessoa menciona um gasto/compra/pagamento, é EXPENSE
- Se menciona recebimento/salário/entrada, é INCOME
- Números por extenso devem ser convertidos: "cinquenta" = 50, "cem" = 100, "mil" = 1000, etc.
- Se não conseguir determinar o tipo (gasto ou receita), retorne null
- Se não conseguir determinar o valor, não inclua amount
- Sempre tente inferir a categoria baseado no contexto
- Se não mencionar forma de pagamento, não inclua paymentMethod

Responda APENAS com JSON válido, sem markdown, sem explicação. Se não for uma transação financeira, responda: {"error": "not_transaction"}`;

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
