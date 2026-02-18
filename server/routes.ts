import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth, registerAuthRoutes, isAuthenticated } from "./replit_integrations/auth";
import {
  verifyWebhookSignature,
  sendWhatsappMessage,
  extractWebhookMessage,
  downloadWhatsappMedia,
} from "./whatsapp-api";
import {
  ensureCompatibleFormat,
  speechToText,
} from "./replit_integrations/audio/client";
import { parseWithAI } from "./ai-parser";
import {
  parseMessage,
  isCommand,
  getMissingFields,
  getFieldQuestion,
  parseFieldAnswer,
} from "./whatsapp-parser";
import { insertManualTransactionSchema, ENTRY_SOURCES } from "@shared/schema";

type EntrySource = (typeof ENTRY_SOURCES)[number];
import { log } from "./index";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  await setupAuth(app);
  registerAuthRoutes(app);

  await storage.seedCategories();

  app.get("/api/dashboard", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const data = await storage.getDashboardData(userId);
      res.json(data);
    } catch (error) {
      console.error("Dashboard error:", error);
      res.status(500).json({ message: "Erro ao carregar dashboard" });
    }
  });

  app.get("/api/transactions", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 15;
      const type = req.query.type as string;
      const category = req.query.category as string;
      const search = req.query.search as string;

      const data = await storage.getTransactions(userId, {
        page,
        limit,
        type,
        category,
        search,
      });
      res.json(data);
    } catch (error) {
      console.error("Transactions error:", error);
      res.status(500).json({ message: "Erro ao carregar transações" });
    }
  });

  app.post("/api/transactions", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const parsed = insertManualTransactionSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          message: "Dados inválidos",
          errors: parsed.error.flatten().fieldErrors,
        });
      }
      const { type, amount, date, title, description, category, paymentMethod } =
        parsed.data;

      const tx = await storage.createTransaction({
        userId,
        type,
        amount,
        date: new Date(date),
        title,
        description: description || null,
        category,
        paymentMethod,
        source: "web_manual",
      });
      res.json(tx);
    } catch (error) {
      console.error("Create transaction error:", error);
      res.status(500).json({ message: "Erro ao criar transação" });
    }
  });

  app.get("/api/categories", async (_req, res) => {
    try {
      const cats = await storage.getCategories();
      res.json(cats);
    } catch (error) {
      res.status(500).json({ message: "Erro ao carregar categorias" });
    }
  });

  app.get("/api/whatsapp/status", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const link = await storage.getWhatsappLinkByUser(userId);
      const activePairing = await storage.getActivePairingCode(userId);

      res.json({
        linked: !!link,
        link: link || undefined,
        pairingCode: activePairing?.code,
        pairingExpiresAt: activePairing?.expiresAt,
      });
    } catch (error) {
      res.status(500).json({ message: "Erro" });
    }
  });

  app.post(
    "/api/whatsapp/generate-code",
    isAuthenticated,
    async (req: any, res) => {
      try {
        const userId = req.user.claims.sub;
        const code = String(Math.floor(100000 + Math.random() * 900000));
        const pc = await storage.createPairingCode(userId, code);
        res.json({ code: pc.code, expiresAt: pc.expiresAt });
      } catch (error) {
        res.status(500).json({ message: "Erro ao gerar código" });
      }
    }
  );

  app.post("/api/whatsapp/unlink", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      await storage.deleteWhatsappLink(userId);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ message: "Erro" });
    }
  });

  app.get("/api/settings", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      let settings = await storage.getSettings(userId);
      if (!settings) {
        settings = await storage.upsertSettings(userId, {
          timezone: "America/Cuiaba",
          defaultCategory: "Outros",
        });
      }
      res.json(settings);
    } catch (error) {
      res.status(500).json({ message: "Erro" });
    }
  });

  app.put("/api/settings", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { timezone, defaultCategory } = req.body;
      if (!timezone || typeof timezone !== "string") {
        return res.status(400).json({ message: "Timezone é obrigatório" });
      }
      const settings = await storage.upsertSettings(userId, {
        timezone,
        defaultCategory: defaultCategory || "Outros",
      });
      res.json(settings);
    } catch (error) {
      res.status(500).json({ message: "Erro ao salvar" });
    }
  });

  app.get("/webhook", (req, res) => {
    log(`GET /webhook received - mode: ${req.query["hub.mode"]}`);
    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];

    if (mode === "subscribe" && token === process.env.WHATSAPP_VERIFY_TOKEN) {
      log("Webhook verified successfully");
      res.status(200).send(challenge);
    } else {
      log("Webhook verification FAILED - token mismatch");
      res.status(403).send("Forbidden");
    }
  });

  app.post("/webhook", async (req, res) => {
    log(`POST /webhook received - body keys: ${Object.keys(req.body || {}).join(", ")}`);
    try {
      const signature = req.headers["x-hub-signature-256"] as string;
      const rawBody = req.rawBody as Buffer;

      if (rawBody && process.env.WHATSAPP_APP_SECRET && signature) {
        if (!verifyWebhookSignature(rawBody, signature)) {
          log(`Webhook signature verification FAILED - sig header: ${signature ? "present" : "missing"}`);
          return res.status(401).send("Invalid signature");
        }
        log("Webhook signature verified OK");
      } else {
        log(`Webhook signature check skipped - rawBody: ${!!rawBody}, secret: ${!!process.env.WHATSAPP_APP_SECRET}, signature: ${!!signature}`);
      }

      const msg = extractWebhookMessage(req.body);
      if (!msg) {
        log("No message extracted from webhook payload");
        return res.status(200).send("OK");
      }

      log(`Message from ${msg.from}: type=${msg.type}, text="${msg.text}"`);

      if (msg.type === "audio" && msg.mediaId) {
        log(`Audio message from ${msg.from}, mediaId=${msg.mediaId}`);
        try {
          await sendWhatsappMessage(msg.from, "Processando seu áudio...");

          const audioBuffer = await downloadWhatsappMedia(msg.mediaId);
          log(`Downloaded audio: ${audioBuffer.length} bytes`);

          const { buffer: compatibleBuffer, format } = await ensureCompatibleFormat(audioBuffer);
          log(`Converted audio to ${format}: ${compatibleBuffer.length} bytes`);

          const transcript = await speechToText(compatibleBuffer, format);
          log(`Transcribed audio from ${msg.from}: "${transcript}"`);

          if (!transcript || transcript.trim().length === 0) {
            await sendWhatsappMessage(msg.from, "Não consegui entender o áudio. Tente novamente ou envie em texto.");
          } else {
            await handleAudioTranscript(msg.from, transcript.trim());
          }
        } catch (error) {
          console.error("Audio processing error:", error);
          await sendWhatsappMessage(
            msg.from,
            "Erro ao processar o áudio. Tente novamente ou envie em texto."
          );
        }
        return res.status(200).send("OK");
      }

      if (msg.type !== "text") {
        if (msg.type === "image") {
          await sendWhatsappMessage(
            msg.from,
            "Imagem recebida. Para registrar, envie o valor, descrição e forma de pagamento em texto."
          );
        }
        return res.status(200).send("OK");
      }

      await handleWhatsappText(msg.from, msg.text);
      res.status(200).send("OK");
    } catch (error) {
      console.error("Webhook error:", error);
      res.status(200).send("OK");
    }
  });

  return httpServer;
}

async function handleAudioTranscript(from: string, transcript: string) {
  const lower = transcript.toLowerCase().trim();

  if (lower.startsWith("vincular ")) {
    await handleWhatsappText(from, transcript, "whatsapp_audio");
    return;
  }

  const link = await storage.getWhatsappLinkByPhone(from);

  if (!link) {
    await sendWhatsappMessage(
      from,
      "Número não vinculado. Abra o painel web, faça login e gere um código de vinculação."
    );
    return;
  }

  const userId = link.userId;

  const convState = await storage.getConversationState(from);
  if (convState && convState.state !== "idle") {
    await handlePendingConversation(from, userId, convState, transcript);
    return;
  }

  const command = isCommand(transcript);
  if (command) {
    await handleCommand(from, userId, command, transcript);
    return;
  }

  log(`AI parsing audio transcript: "${transcript}"`);
  const parsed = await parseWithAI(transcript);

  if (!parsed) {
    log(`AI parser could not interpret: "${transcript}"`);
    await sendWhatsappMessage(
      from,
      `Ouvi: "${transcript}"\nNão consegui identificar uma transação. Tente dizer algo como "Gastei cinquenta reais no mercado".`
    );
    return;
  }

  log(`AI parsed result: type=${parsed.type}, amount=${parsed.amount}, title=${parsed.title}, category=${parsed.category}, paymentMethod=${parsed.paymentMethod}`);

  const missingField = getMissingFields(parsed as any);
  if (missingField) {
    await storage.upsertConversationState(from, `asking_${missingField}`, {
      parsed,
      source: "whatsapp_audio",
    });
    await sendWhatsappMessage(from, getFieldQuestion(missingField));
    return;
  }

  await saveTransaction(from, userId, parsed, "whatsapp_audio");
}

async function handleWhatsappText(from: string, text: string, source: EntrySource = "whatsapp_text") {
  const link = await storage.getWhatsappLinkByPhone(from);
  const command = isCommand(text);

  if (command === "VINCULAR") {
    const code = text.replace(/vincular\s*/i, "").trim();
    log(`Pairing attempt: code="${code}" from=${from}`);
    const pc = await storage.getPairingCode(code);
    log(`Pairing code lookup result: ${pc ? `found (id=${pc.id}, userId=${pc.userId}, expires=${pc.expiresAt})` : "NOT FOUND"}`);
    if (pc) {
      await storage.createWhatsappLink(pc.userId, from);
      await storage.markPairingCodeUsed(pc.id);
      await storage.upsertConversationState(from, "idle");
      log(`WhatsApp linked successfully: ${from} -> ${pc.userId}`);
      await sendWhatsappMessage(from, "WhatsApp vinculado com sucesso! Agora você pode registrar transações enviando mensagens como 'Gastei 50 no mercado'.");
    } else {
      log(`Pairing FAILED for code="${code}"`);
      await sendWhatsappMessage(from, "Código inválido ou expirado. Gere um novo código no painel web.");
    }
    return;
  }

  if (!link) {
    await sendWhatsappMessage(
      from,
      "Número não vinculado. Abra o painel web, faça login e gere um código de vinculação."
    );
    return;
  }

  const userId = link.userId;

  if (command) {
    await handleCommand(from, userId, command, text);
    return;
  }

  const convState = await storage.getConversationState(from);

  if (convState && convState.state !== "idle") {
    await handlePendingConversation(from, userId, convState, text);
    return;
  }

  const parsed = parseMessage(text);
  if (!parsed) {
    await sendWhatsappMessage(
      from,
      'Não entendi. Envie algo como "Gastei 50 no mercado" ou use comandos como SALDO, GASTOS HOJE, RESUMO MÊS.'
    );
    return;
  }

  const missingField = getMissingFields(parsed);
  if (missingField) {
    await storage.upsertConversationState(from, `asking_${missingField}`, {
      parsed,
      source,
    });
    await sendWhatsappMessage(from, getFieldQuestion(missingField));
    return;
  }

  await saveTransaction(from, userId, parsed, source);
}

async function handlePendingConversation(
  from: string,
  userId: string,
  convState: any,
  answer: string
) {
  const state = convState.state as string;
  const pendingData = convState.pendingData as any;

  if (state === "confirm_delete") {
    const lower = answer.toLowerCase().trim();
    if (lower === "sim" || lower === "s" || lower === "confirmo") {
      const lastTx = await storage.getLastTransaction(userId);
      if (lastTx) {
        await storage.deleteTransaction(lastTx.id, userId);
        await sendWhatsappMessage(from, `Transação "${lastTx.title}" apagada.`);
      }
    } else {
      await sendWhatsappMessage(from, "Cancelado.");
    }
    await storage.upsertConversationState(from, "idle");
    return;
  }

  if (state === "correcting") {
    const field = pendingData?.currentField;
    const txId = pendingData?.txId;
    if (field && txId) {
      const value = parseFieldAnswer(field, answer);
      const updateData: any = {};
      if (field === "amount") updateData.amount = String(value);
      else if (field === "date") updateData.date = new Date(value);
      else if (field === "category") updateData.category = value;
      else if (field === "paymentMethod") updateData.paymentMethod = value;
      else if (field === "title") updateData.title = value;

      await storage.updateTransaction(txId, userId, updateData);
      await sendWhatsappMessage(from, "Corrigido! Deseja corrigir outro campo? (valor/data/categoria/pagamento/título) ou envie NÃO para finalizar.");
      await storage.upsertConversationState(from, "ask_correct_field", { txId });
    }
    return;
  }

  if (state === "ask_correct_field") {
    const lower = answer.toLowerCase().trim();
    if (lower === "não" || lower === "nao" || lower === "n") {
      await sendWhatsappMessage(from, "Ok!");
      await storage.upsertConversationState(from, "idle");
      return;
    }
    const fieldMap: Record<string, string> = {
      valor: "amount",
      data: "date",
      categoria: "category",
      pagamento: "paymentMethod",
      "título": "title",
      titulo: "title",
    };
    const field = fieldMap[lower];
    if (field) {
      await storage.upsertConversationState(from, "correcting", {
        txId: pendingData?.txId,
        currentField: field,
      });
      await sendWhatsappMessage(from, `Informe o novo ${lower}:`);
    } else {
      await sendWhatsappMessage(from, "Campo não reconhecido. Escolha: valor, data, categoria, pagamento ou título.");
    }
    return;
  }

  if (state.startsWith("asking_")) {
    const field = state.replace("asking_", "");
    const parsed = pendingData?.parsed;
    if (!parsed) {
      await storage.upsertConversationState(from, "idle");
      return;
    }

    const value = parseFieldAnswer(field, answer);
    parsed[field] = value;

    const nextMissing = getMissingFields(parsed);
    if (nextMissing) {
      await storage.upsertConversationState(from, `asking_${nextMissing}`, {
        parsed,
      });
      await sendWhatsappMessage(from, getFieldQuestion(nextMissing));
      return;
    }

    await saveTransaction(from, userId, parsed, pendingData?.source || "whatsapp_text");
  }
}

async function saveTransaction(
  from: string,
  userId: string,
  parsed: any,
  source: EntrySource = "whatsapp_text"
) {
  const title = parsed.title || "Transação";
  const date = parsed.date || new Date();

  const tx = await storage.createTransaction({
    userId,
    type: parsed.type,
    amount: String(parsed.amount),
    date,
    title,
    description: parsed.description || null,
    category: parsed.category || "Outros",
    paymentMethod: parsed.paymentMethod || "OUTRO",
    source,
    confidence: String(parsed.confidence || 0.5),
  });

  const paymentLabels: Record<string, string> = {
    PIX: "PIX",
    DEBITO: "Débito",
    CREDITO: "Crédito",
    DINHEIRO: "Dinheiro",
    TRANSFERENCIA: "Transferência",
    BOLETO: "Boleto",
    OUTRO: "Outro",
  };

  const dateStr =
    date.toDateString() === new Date().toDateString()
      ? "hoje"
      : date.toLocaleDateString("pt-BR");

  const amountFmt = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(parsed.amount);

  await sendWhatsappMessage(
    from,
    `Salvei: ${amountFmt}, ${title}, ${dateStr}, ${paymentLabels[parsed.paymentMethod] || parsed.paymentMethod}, ${parsed.category}.`
  );
  await storage.upsertConversationState(from, "idle");
}

async function handleCommand(
  from: string,
  userId: string,
  command: string,
  _text: string
) {
  const fmt = (n: number) =>
    new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(n);

  switch (command) {
    case "SALDO": {
      const data = await storage.getDashboardData(userId);
      await sendWhatsappMessage(
        from,
        `Saldo geral: ${fmt(data.balance)}\nMês: entradas ${fmt(data.monthIncome)}, saídas ${fmt(data.monthExpense)}\nHoje: entradas ${fmt(data.todayIncome)}, saídas ${fmt(data.todayExpense)}`
      );
      break;
    }
    case "GASTOS_HOJE": {
      const data = await storage.getDashboardData(userId);
      await sendWhatsappMessage(from, `Gastos hoje: ${fmt(data.todayExpense)}`);
      break;
    }
    case "RECEITAS_HOJE": {
      const data = await storage.getDashboardData(userId);
      await sendWhatsappMessage(from, `Receitas hoje: ${fmt(data.todayIncome)}`);
      break;
    }
    case "RESUMO_MES": {
      const data = await storage.getDashboardData(userId);
      const saldoMes = data.monthIncome - data.monthExpense;
      await sendWhatsappMessage(
        from,
        `Resumo do mês:\nEntradas: ${fmt(data.monthIncome)}\nSaídas: ${fmt(data.monthExpense)}\nSaldo: ${fmt(saldoMes)}`
      );
      break;
    }
    case "CATEGORIAS_MES": {
      const data = await storage.getDashboardData(userId);
      if (data.categoryBreakdown.length === 0) {
        await sendWhatsappMessage(from, "Nenhum gasto por categoria este mês.");
      } else {
        const lines = data.categoryBreakdown
          .map((c) => `${c.name}: ${fmt(c.value)}`)
          .join("\n");
        await sendWhatsappMessage(from, `Gastos por categoria:\n${lines}`);
      }
      break;
    }
    case "ULTIMAS_5": {
      const result = await storage.getTransactions(userId, {
        page: 1,
        limit: 5,
      });
      if (result.transactions.length === 0) {
        await sendWhatsappMessage(from, "Nenhuma transação registrada.");
      } else {
        const lines = result.transactions
          .map((tx) => {
            const sign = tx.type === "INCOME" ? "+" : "-";
            return `${sign}${fmt(parseFloat(tx.amount))} ${tx.title} (${tx.category})`;
          })
          .join("\n");
        await sendWhatsappMessage(from, `Últimas transações:\n${lines}`);
      }
      break;
    }
    case "APAGAR_ULTIMA": {
      const lastTx = await storage.getLastTransaction(userId);
      if (!lastTx) {
        await sendWhatsappMessage(from, "Nenhuma transação para apagar.");
      } else {
        await storage.upsertConversationState(from, "confirm_delete", {
          txId: lastTx.id,
        });
        await sendWhatsappMessage(
          from,
          `Apagar "${lastTx.title}" (${fmt(parseFloat(lastTx.amount))})? Responda SIM ou NÃO.`
        );
      }
      break;
    }
    case "CORRIGIR_ULTIMA": {
      const lastTx = await storage.getLastTransaction(userId);
      if (!lastTx) {
        await sendWhatsappMessage(from, "Nenhuma transação para corrigir.");
      } else {
        await storage.upsertConversationState(from, "ask_correct_field", {
          txId: lastTx.id,
        });
        await sendWhatsappMessage(
          from,
          `Corrigir "${lastTx.title}" (${fmt(parseFloat(lastTx.amount))}). Qual campo? (valor/data/categoria/pagamento/título)`
        );
      }
      break;
    }
  }
}
