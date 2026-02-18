import { db } from "../server/db";
import { users } from "../shared/models/auth";
import { whatsappLinks, conversationStates, transactions } from "../shared/schema";
import { eq } from "drizzle-orm";

const BASE_URL = process.env.LOAD_TEST_URL || "http://localhost:5000";
const NUM_USERS = 100;
const TEST_PREFIX = "LOADTEST";

const SAMPLE_MESSAGES = [
  "Gastei 50 reais no mercado",
  "Paguei 30 no almoço com pix",
  "Comprei roupa por 120 reais no cartão de crédito",
  "Gastei 15 reais no uber",
  "Recebi 3000 de salário",
  "Paguei 800 de aluguel",
  "Gastei 45 na farmácia",
  "Comprei gasolina 200 reais débito",
  "Paguei 60 de internet",
  "Gastei 25 no ifood",
  "Recebi 500 de freelance",
  "Paguei 150 de luz",
  "Gastei 80 no churrasco",
  "Comprei presente 90 reais",
  "Paguei 35 de estacionamento",
  "Gastei 40 na padaria",
  "Recebi 200 do cliente",
  "Paguei 55 no spotify e netflix",
  "Gastei 70 no dentista",
  "Comprei livro 45 reais",
];

function generatePhone(index: number): string {
  return `5500${TEST_PREFIX}${String(index).padStart(4, "0")}`;
}

function generateUserId(index: number): string {
  return `${TEST_PREFIX}_user_${String(index).padStart(4, "0")}`;
}

function buildWebhookPayload(phone: string, message: string) {
  return {
    object: "whatsapp_business_account",
    entry: [
      {
        id: "TEST_ENTRY",
        changes: [
          {
            value: {
              messaging_product: "whatsapp",
              metadata: {
                display_phone_number: "15551234567",
                phone_number_id: "TEST_PHONE_ID",
              },
              contacts: [{ profile: { name: "Test User" }, wa_id: phone }],
              messages: [
                {
                  from: phone,
                  id: `wamid.TEST_${Date.now()}_${Math.random().toString(36).slice(2)}`,
                  timestamp: String(Math.floor(Date.now() / 1000)),
                  type: "text",
                  text: { body: message },
                },
              ],
            },
            field: "messages",
          },
        ],
      },
    ],
  };
}

interface RequestResult {
  userId: string;
  phone: string;
  message: string;
  status: number;
  durationMs: number;
  error?: string;
}

async function sendWebhookRequest(
  phone: string,
  message: string,
  userId: string
): Promise<RequestResult> {
  const payload = buildWebhookPayload(phone, message);
  const start = performance.now();

  try {
    const response = await fetch(`${BASE_URL}/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const durationMs = performance.now() - start;
    return {
      userId,
      phone,
      message,
      status: response.status,
      durationMs,
    };
  } catch (error: any) {
    const durationMs = performance.now() - start;
    return {
      userId,
      phone,
      message,
      status: 0,
      durationMs,
      error: error.message,
    };
  }
}

async function setupTestData() {
  console.log(`\n--- PREPARANDO DADOS DE TESTE ---`);
  console.log(`Criando ${NUM_USERS} usuários de teste...\n`);

  for (let i = 0; i < NUM_USERS; i++) {
    const userId = generateUserId(i);
    const phone = generatePhone(i);

    await db
      .insert(users)
      .values({
        id: userId,
        email: `${userId}@loadtest.local`,
        firstName: `Test`,
        lastName: `User ${i}`,
      })
      .onConflictDoNothing();

    await db
      .insert(whatsappLinks)
      .values({
        userId,
        phoneNumber: phone,
      })
      .onConflictDoNothing();

    await db
      .insert(conversationStates)
      .values({
        phoneNumber: phone,
        state: "idle",
      })
      .onConflictDoNothing();

    if ((i + 1) % 25 === 0) {
      console.log(`  ${i + 1}/${NUM_USERS} usuários criados`);
    }
  }

  console.log(`  ${NUM_USERS} usuários prontos!\n`);
}

async function cleanupTestData() {
  console.log(`\n--- LIMPANDO DADOS DE TESTE ---`);

  for (let i = 0; i < NUM_USERS; i++) {
    const userId = generateUserId(i);
    const phone = generatePhone(i);

    await db
      .delete(transactions)
      .where(eq(transactions.userId, userId));
    await db
      .delete(conversationStates)
      .where(eq(conversationStates.phoneNumber, phone));
    await db.delete(whatsappLinks).where(eq(whatsappLinks.userId, userId));
    await db.delete(users).where(eq(users.id, userId));
  }

  console.log(`  Dados de teste removidos.\n`);
}

function printReport(results: RequestResult[], totalTimeMs: number) {
  const successful = results.filter((r) => r.status === 200);
  const failed = results.filter((r) => r.status !== 200);
  const durations = results.map((r) => r.durationMs).sort((a, b) => a - b);

  const avg = durations.reduce((a, b) => a + b, 0) / durations.length;
  const min = durations[0];
  const max = durations[durations.length - 1];
  const median = durations[Math.floor(durations.length / 2)];
  const p95 = durations[Math.floor(durations.length * 0.95)];
  const p99 = durations[Math.floor(durations.length * 0.99)];

  console.log(`\n${"=".repeat(60)}`);
  console.log(`  RELATÓRIO DE TESTE DE CARGA`);
  console.log(`${"=".repeat(60)}`);
  console.log(`  Usuários simultâneos:  ${NUM_USERS}`);
  console.log(`  Tempo total:           ${(totalTimeMs / 1000).toFixed(2)}s`);
  console.log(`  Requisições/segundo:   ${(NUM_USERS / (totalTimeMs / 1000)).toFixed(1)}`);
  console.log(`${"─".repeat(60)}`);
  console.log(`  RESULTADOS`);
  console.log(`${"─".repeat(60)}`);
  console.log(`  Sucesso (200):         ${successful.length}/${NUM_USERS} (${((successful.length / NUM_USERS) * 100).toFixed(1)}%)`);
  console.log(`  Falhas:                ${failed.length}/${NUM_USERS}`);
  console.log(`${"─".repeat(60)}`);
  console.log(`  TEMPOS DE RESPOSTA`);
  console.log(`${"─".repeat(60)}`);
  console.log(`  Mínimo:                ${min.toFixed(0)}ms`);
  console.log(`  Máximo:                ${max.toFixed(0)}ms`);
  console.log(`  Média:                 ${avg.toFixed(0)}ms`);
  console.log(`  Mediana (p50):         ${median.toFixed(0)}ms`);
  console.log(`  Percentil 95 (p95):    ${p95.toFixed(0)}ms`);
  console.log(`  Percentil 99 (p99):    ${p99.toFixed(0)}ms`);
  console.log(`${"=".repeat(60)}`);

  if (failed.length > 0) {
    console.log(`\n  FALHAS:`);
    failed.slice(0, 10).forEach((r) => {
      console.log(`    ${r.phone}: status=${r.status} ${r.error || ""} (${r.durationMs.toFixed(0)}ms)`);
    });
    if (failed.length > 10) {
      console.log(`    ... e mais ${failed.length - 10} falhas`);
    }
  }

  const brackets = [
    { label: "< 100ms", max: 100 },
    { label: "100-500ms", max: 500 },
    { label: "500ms-1s", max: 1000 },
    { label: "1s-2s", max: 2000 },
    { label: "2s-5s", max: 5000 },
    { label: "> 5s", max: Infinity },
  ];

  console.log(`\n  DISTRIBUIÇÃO DE TEMPO:`);
  let prevMax = 0;
  for (const bracket of brackets) {
    const count = durations.filter(
      (d) => d >= prevMax && d < bracket.max
    ).length;
    const bar = "#".repeat(Math.ceil((count / NUM_USERS) * 40));
    console.log(
      `    ${bracket.label.padEnd(12)} ${String(count).padStart(4)} ${bar}`
    );
    prevMax = bracket.max;
  }

  console.log(`${"=".repeat(60)}\n`);
}

async function runLoadTest() {
  console.log(`\n${"=".repeat(60)}`);
  console.log(`  TESTE DE CARGA - ${NUM_USERS} USUÁRIOS SIMULTÂNEOS`);
  console.log(`  Servidor: ${BASE_URL}`);
  console.log(`${"=".repeat(60)}`);

  await setupTestData();

  console.log(`--- EXECUTANDO TESTE ---`);
  console.log(`Enviando ${NUM_USERS} requisições simultâneas...\n`);

  const requests: Promise<RequestResult>[] = [];
  const totalStart = performance.now();

  for (let i = 0; i < NUM_USERS; i++) {
    const phone = generatePhone(i);
    const userId = generateUserId(i);
    const message = SAMPLE_MESSAGES[i % SAMPLE_MESSAGES.length];
    requests.push(sendWebhookRequest(phone, message, userId));
  }

  const results = await Promise.all(requests);
  const totalTimeMs = performance.now() - totalStart;

  printReport(results, totalTimeMs);

  await cleanupTestData();

  process.exit(0);
}

runLoadTest().catch((err) => {
  console.error("Erro fatal:", err);
  process.exit(1);
});
