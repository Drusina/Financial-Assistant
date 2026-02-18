export interface ParsedTransaction {
  type: "INCOME" | "EXPENSE";
  amount?: number;
  date?: Date;
  title?: string;
  description?: string;
  category?: string;
  paymentMethod?: string;
  confidence: number;
}

const EXPENSE_KEYWORDS = [
  "gastei",
  "paguei",
  "comprei",
  "gasto",
  "pago",
  "despesa",
  "débito",
  "debito",
  "saída",
  "saida",
  "perdi",
];
const INCOME_KEYWORDS = [
  "recebi",
  "ganhei",
  "entrou",
  "receita",
  "salário",
  "salario",
  "renda",
  "crédito",
  "credito",
  "entrada",
  "faturei",
];

const CATEGORY_MAP: Record<string, string[]> = {
  Alimentação: [
    "mercado",
    "supermercado",
    "almoço",
    "almoco",
    "jantar",
    "café",
    "cafe",
    "lanche",
    "comida",
    "restaurante",
    "pizza",
    "hamburguer",
    "padaria",
    "açougue",
    "acougue",
    "feira",
    "hortifruti",
    "ifood",
    "rappi",
    "delivery",
  ],
  Transporte: [
    "uber",
    "99",
    "gasolina",
    "combustível",
    "combustivel",
    "diesel",
    "estacionamento",
    "pedágio",
    "pedagio",
    "ônibus",
    "onibus",
    "metrô",
    "metro",
    "passagem",
    "táxi",
    "taxi",
    "carro",
    "moto",
    "manutenção",
  ],
  Moradia: [
    "aluguel",
    "condomínio",
    "condominio",
    "iptu",
    "luz",
    "energia",
    "água",
    "agua",
    "gás",
    "gas",
    "internet",
    "reforma",
    "casa",
    "apartamento",
  ],
  Saúde: [
    "farmácia",
    "farmacia",
    "médico",
    "medico",
    "remédio",
    "remedio",
    "consulta",
    "exame",
    "dentista",
    "hospital",
    "plano de saúde",
    "academia",
  ],
  Educação: [
    "escola",
    "faculdade",
    "curso",
    "livro",
    "material",
    "matrícula",
    "matricula",
    "mensalidade",
  ],
  Lazer: [
    "cinema",
    "show",
    "festa",
    "viagem",
    "passeio",
    "bar",
    "cerveja",
    "churrasco",
    "entretenimento",
    "jogo",
    "ingresso",
  ],
  Compras: [
    "roupa",
    "sapato",
    "tênis",
    "tenis",
    "celular",
    "eletrônico",
    "eletronico",
    "presente",
    "shopping",
    "loja",
  ],
  Assinaturas: [
    "netflix",
    "spotify",
    "youtube",
    "disney",
    "amazon",
    "prime",
    "streaming",
    "assinatura",
  ],
  "Impostos/Taxas": [
    "imposto",
    "taxa",
    "multa",
    "ir",
    "inss",
    "darf",
  ],
  Serviços: [
    "cabeleireiro",
    "barbeiro",
    "lavanderia",
    "faxina",
    "conserto",
    "reparo",
  ],
  Salário: ["salário", "salario", "holerite", "pagamento"],
  Freelance: ["freelance", "freela", "projeto", "cliente"],
};

const PAYMENT_MAP: Record<string, string[]> = {
  PIX: ["pix"],
  DEBITO: ["débito", "debito", "cartão de débito"],
  CREDITO: ["crédito", "credito", "cartão de crédito", "cartao"],
  DINHEIRO: ["dinheiro", "espécie", "especie", "cash"],
  TRANSFERENCIA: ["transferência", "transferencia", "ted", "doc"],
  BOLETO: ["boleto"],
};

export function parseMessage(text: string): ParsedTransaction | null {
  const lower = text.toLowerCase().trim();

  let type: "INCOME" | "EXPENSE" | undefined;
  if (EXPENSE_KEYWORDS.some((k) => lower.includes(k))) {
    type = "EXPENSE";
  } else if (INCOME_KEYWORDS.some((k) => lower.includes(k))) {
    type = "INCOME";
  }

  if (!type) return null;

  const amount = extractAmount(lower);
  const date = extractDate(lower);
  const category = inferCategory(lower);
  const paymentMethod = inferPaymentMethod(lower);
  const title = extractTitle(lower, type);

  let confidence = 0.5;
  if (amount) confidence += 0.2;
  if (category) confidence += 0.1;
  if (paymentMethod) confidence += 0.1;
  if (title) confidence += 0.1;

  return {
    type,
    amount,
    date,
    title,
    category,
    paymentMethod,
    confidence: Math.min(confidence, 1),
  };
}

function extractAmount(text: string): number | undefined {
  const patterns = [
    /r\$\s*([\d.,]+)/i,
    /(\d+[.,]\d{2})/,
    /(\d+)\s*(?:reais|real)/,
    /(?:gastei|paguei|recebi|ganhei|comprei|entrou)\s+(\d+[.,]?\d*)/i,
    /(\d+[.,]?\d*)\s+(?:no|na|com|de|do|da|em|pro|pra)/i,
  ];

  for (const pat of patterns) {
    const match = text.match(pat);
    if (match) {
      const raw = match[1].replace(",", ".");
      const num = parseFloat(raw);
      if (!isNaN(num) && num > 0) return num;
    }
  }
  return undefined;
}

function extractDate(text: string): Date | undefined {
  const now = new Date();

  if (/\bhoje\b/.test(text)) return now;
  if (/\bontem\b/.test(text)) {
    return new Date(now.getTime() - 24 * 60 * 60 * 1000);
  }
  if (/\banteontem\b/.test(text)) {
    return new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
  }

  const dayMatch = text.match(/dia\s+(\d{1,2})/);
  if (dayMatch) {
    const day = parseInt(dayMatch[1]);
    const d = new Date(now.getFullYear(), now.getMonth(), day);
    if (d > now) d.setMonth(d.getMonth() - 1);
    return d;
  }

  const dateMatch = text.match(/(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?/);
  if (dateMatch) {
    const day = parseInt(dateMatch[1]);
    const month = parseInt(dateMatch[2]) - 1;
    const year = dateMatch[3]
      ? parseInt(dateMatch[3]) + (dateMatch[3].length === 2 ? 2000 : 0)
      : now.getFullYear();
    return new Date(year, month, day);
  }

  return undefined;
}

function inferCategory(text: string): string | undefined {
  for (const [category, keywords] of Object.entries(CATEGORY_MAP)) {
    if (keywords.some((k) => text.includes(k))) {
      return category;
    }
  }
  return undefined;
}

function inferPaymentMethod(text: string): string | undefined {
  for (const [method, keywords] of Object.entries(PAYMENT_MAP)) {
    if (keywords.some((k) => text.includes(k))) {
      return method;
    }
  }
  return undefined;
}

function extractTitle(text: string, type: "INCOME" | "EXPENSE"): string | undefined {
  const cleaners = [
    ...EXPENSE_KEYWORDS,
    ...INCOME_KEYWORDS,
    "hoje",
    "ontem",
    "anteontem",
    "r\\$",
    "reais",
    "real",
  ];

  let cleaned = text;
  for (const word of cleaners) {
    cleaned = cleaned.replace(new RegExp(word, "gi"), "");
  }

  cleaned = cleaned
    .replace(/[\d.,]+/g, "")
    .replace(/\b(no|na|com|de|do|da|em|pro|pra|para|pelo|pela)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length >= 2 && cleaned.length <= 60) {
    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  }
  return undefined;
}

export function isCommand(text: string): string | null {
  const lower = text.toLowerCase().trim();
  const commands: Record<string, string[]> = {
    SALDO: ["saldo", "saldo atual", "quanto tenho"],
    GASTOS_HOJE: ["gastos hoje", "gastei hoje", "despesas hoje", "quanto gastei hoje"],
    RECEITAS_HOJE: ["receitas hoje", "recebi hoje", "entradas hoje", "quanto recebi hoje"],
    RESUMO_MES: ["resumo mês", "resumo mes", "resumo do mês", "resumo do mes", "resumo mensal"],
    CATEGORIAS_MES: [
      "categorias mês",
      "categorias mes",
      "categorias do mês",
      "categorias do mes",
      "gastos por categoria",
      "gastos categoria",
    ],
    ULTIMAS_5: ["últimas 5", "ultimas 5", "últimas cinco", "ultimas cinco", "últimos lançamentos", "ultimos lancamentos"],
    APAGAR_ULTIMA: ["apagar última", "apagar ultima", "deletar última", "deletar ultima", "excluir última", "excluir ultima"],
    CORRIGIR_ULTIMA: ["corrigir última", "corrigir ultima", "editar última", "editar ultima"],
  };

  for (const [cmd, keywords] of Object.entries(commands)) {
    if (keywords.some((k) => lower === k || lower.startsWith(k))) {
      return cmd;
    }
  }

  if (lower.startsWith("vincular ")) return "VINCULAR";

  return null;
}

export function getMissingFields(parsed: ParsedTransaction): string | null {
  if (!parsed.amount) return "amount";
  if (!parsed.paymentMethod) return "paymentMethod";
  if (!parsed.category) return "category";
  return null;
}

export function getFieldQuestion(field: string): string {
  switch (field) {
    case "amount":
      return "Qual o valor?";
    case "paymentMethod":
      return "Forma de pagamento? (PIX/Débito/Crédito/Dinheiro/Transferência/Boleto)";
    case "category":
      return "Qual a categoria? (Alimentação/Transporte/Moradia/Saúde/Educação/Lazer/Compras/Assinaturas/Serviços/Outros)";
    case "title":
      return "Qual o título/descrição curta?";
    default:
      return `Informe: ${field}`;
  }
}

export function parseFieldAnswer(field: string, answer: string): any {
  const lower = answer.toLowerCase().trim();

  if (field === "amount") {
    const num = extractAmount(lower) || parseFloat(lower.replace(",", "."));
    return isNaN(num) ? undefined : num;
  }

  if (field === "paymentMethod") {
    const map: Record<string, string> = {
      pix: "PIX",
      "débito": "DEBITO",
      debito: "DEBITO",
      "crédito": "CREDITO",
      credito: "CREDITO",
      dinheiro: "DINHEIRO",
      "transferência": "TRANSFERENCIA",
      transferencia: "TRANSFERENCIA",
      boleto: "BOLETO",
    };
    return map[lower] || "OUTRO";
  }

  if (field === "category") {
    const normalized = lower.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    for (const cat of Object.keys(CATEGORY_MAP)) {
      const catNorm = cat
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
      if (normalized.includes(catNorm) || catNorm.includes(normalized)) {
        return cat;
      }
    }
    return answer.charAt(0).toUpperCase() + answer.slice(1);
  }

  return answer;
}
