import {
  transactions,
  whatsappLinks,
  pairingCodes,
  conversationStates,
  userSettings,
  categories,
  type Transaction,
  type InsertTransaction,
  type WhatsappLink,
  type PairingCode,
  type ConversationState,
  type UserSettings,
  type Category,
  DEFAULT_CATEGORIES,
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, and, gte, lte, sql, ilike, count } from "drizzle-orm";

export interface IStorage {
  getTransactions(
    userId: string,
    filters: {
      page: number;
      limit: number;
      type?: string;
      category?: string;
      search?: string;
      startDate?: Date;
      endDate?: Date;
    }
  ): Promise<{ transactions: Transaction[]; total: number; pages: number }>;
  createTransaction(data: InsertTransaction): Promise<Transaction>;
  getLastTransaction(userId: string): Promise<Transaction | undefined>;
  deleteTransaction(id: number, userId: string): Promise<boolean>;
  updateTransaction(
    id: number,
    userId: string,
    data: Partial<InsertTransaction>
  ): Promise<Transaction | undefined>;

  getDashboardData(userId: string): Promise<{
    balance: number;
    monthIncome: number;
    monthExpense: number;
    todayIncome: number;
    todayExpense: number;
    categoryBreakdown: { name: string; value: number }[];
    dailyTotals: { date: string; income: number; expense: number }[];
  }>;

  getWhatsappLinkByUser(userId: string): Promise<WhatsappLink | undefined>;
  getWhatsappLinkByPhone(phone: string): Promise<WhatsappLink | undefined>;
  createWhatsappLink(userId: string, phone: string): Promise<WhatsappLink>;
  deleteWhatsappLink(userId: string): Promise<void>;

  createPairingCode(userId: string, code: string): Promise<PairingCode>;
  getPairingCode(code: string): Promise<PairingCode | undefined>;
  getActivePairingCode(userId: string): Promise<PairingCode | undefined>;
  markPairingCodeUsed(id: number): Promise<void>;

  getConversationState(phone: string): Promise<ConversationState | undefined>;
  upsertConversationState(
    phone: string,
    state: string,
    pendingData?: any
  ): Promise<void>;

  getSettings(userId: string): Promise<UserSettings | undefined>;
  upsertSettings(
    userId: string,
    data: { timezone?: string; defaultCategory?: string }
  ): Promise<UserSettings>;

  getCategories(): Promise<Category[]>;
  seedCategories(): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  async getTransactions(
    userId: string,
    filters: {
      page: number;
      limit: number;
      type?: string;
      category?: string;
      search?: string;
    }
  ) {
    const conditions = [eq(transactions.userId, userId)];
    if (filters.type && filters.type !== "all") {
      conditions.push(eq(transactions.type, filters.type as any));
    }
    if (filters.category && filters.category !== "all") {
      conditions.push(eq(transactions.category, filters.category));
    }
    if (filters.search) {
      conditions.push(ilike(transactions.title, `%${filters.search}%`));
    }
    const where = and(...conditions);

    const [totalResult] = await db
      .select({ count: count() })
      .from(transactions)
      .where(where);
    const total = totalResult?.count || 0;

    const rows = await db
      .select()
      .from(transactions)
      .where(where)
      .orderBy(desc(transactions.date))
      .limit(filters.limit)
      .offset((filters.page - 1) * filters.limit);

    return {
      transactions: rows,
      total,
      pages: Math.ceil(total / filters.limit),
    };
  }

  async createTransaction(data: InsertTransaction): Promise<Transaction> {
    const [tx] = await db.insert(transactions).values(data).returning();
    return tx;
  }

  async getLastTransaction(userId: string): Promise<Transaction | undefined> {
    const [tx] = await db
      .select()
      .from(transactions)
      .where(eq(transactions.userId, userId))
      .orderBy(desc(transactions.createdAt))
      .limit(1);
    return tx;
  }

  async deleteTransaction(id: number, userId: string): Promise<boolean> {
    const result = await db
      .delete(transactions)
      .where(and(eq(transactions.id, id), eq(transactions.userId, userId)))
      .returning();
    return result.length > 0;
  }

  async updateTransaction(
    id: number,
    userId: string,
    data: Partial<InsertTransaction>
  ): Promise<Transaction | undefined> {
    const [tx] = await db
      .update(transactions)
      .set(data)
      .where(and(eq(transactions.id, id), eq(transactions.userId, userId)))
      .returning();
    return tx;
  }

  async getDashboardData(userId: string) {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const allTx = await db
      .select()
      .from(transactions)
      .where(eq(transactions.userId, userId));

    let balance = 0;
    let monthIncome = 0;
    let monthExpense = 0;
    let todayIncome = 0;
    let todayExpense = 0;
    const catMap = new Map<string, number>();
    const dailyMap = new Map<string, { income: number; expense: number }>();

    for (let i = 0; i < 7; i++) {
      const d = new Date(sevenDaysAgo.getTime() + i * 24 * 60 * 60 * 1000);
      const key = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
      dailyMap.set(key, { income: 0, expense: 0 });
    }

    for (const tx of allTx) {
      const amt = parseFloat(tx.amount);
      const txDate = new Date(tx.date!);

      if (tx.type === "INCOME") {
        balance += amt;
      } else {
        balance -= amt;
      }

      if (txDate >= startOfMonth) {
        if (tx.type === "INCOME") monthIncome += amt;
        else monthExpense += amt;
      }

      if (txDate >= startOfDay) {
        if (tx.type === "INCOME") todayIncome += amt;
        else todayExpense += amt;
      }

      if (txDate >= startOfMonth && tx.type === "EXPENSE") {
        catMap.set(tx.category, (catMap.get(tx.category) || 0) + amt);
      }

      if (txDate >= sevenDaysAgo) {
        const key = `${String(txDate.getDate()).padStart(2, "0")}/${String(txDate.getMonth() + 1).padStart(2, "0")}`;
        const entry = dailyMap.get(key);
        if (entry) {
          if (tx.type === "INCOME") entry.income += amt;
          else entry.expense += amt;
        }
      }
    }

    return {
      balance,
      monthIncome,
      monthExpense,
      todayIncome,
      todayExpense,
      categoryBreakdown: Array.from(catMap.entries())
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value),
      dailyTotals: Array.from(dailyMap.entries()).map(([date, data]) => ({
        date,
        ...data,
      })),
    };
  }

  async getWhatsappLinkByUser(userId: string) {
    const [link] = await db
      .select()
      .from(whatsappLinks)
      .where(eq(whatsappLinks.userId, userId));
    return link;
  }

  async getWhatsappLinkByPhone(phone: string) {
    const [link] = await db
      .select()
      .from(whatsappLinks)
      .where(eq(whatsappLinks.phoneNumber, phone));
    return link;
  }

  async createWhatsappLink(userId: string, phone: string) {
    const existing = await this.getWhatsappLinkByUser(userId);
    if (existing) {
      await db
        .delete(whatsappLinks)
        .where(eq(whatsappLinks.userId, userId));
    }
    const [link] = await db
      .insert(whatsappLinks)
      .values({ userId, phoneNumber: phone })
      .returning();
    return link;
  }

  async deleteWhatsappLink(userId: string) {
    await db.delete(whatsappLinks).where(eq(whatsappLinks.userId, userId));
  }

  async createPairingCode(userId: string, code: string) {
    await db
      .delete(pairingCodes)
      .where(and(eq(pairingCodes.userId, userId), eq(pairingCodes.used, false)));
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const [pc] = await db
      .insert(pairingCodes)
      .values({ userId, code, expiresAt })
      .returning();
    return pc;
  }

  async getPairingCode(code: string) {
    const now = new Date();
    console.log(`[getPairingCode] Looking for code="${code}", now=${now.toISOString()}`);
    const allCodes = await db
      .select()
      .from(pairingCodes)
      .where(eq(pairingCodes.code, code));
    if (allCodes.length > 0) {
      const c = allCodes[0];
      console.log(`[getPairingCode] Found code: used=${c.used}, expiresAt=${c.expiresAt}, expired=${new Date(c.expiresAt) < now}`);
    } else {
      console.log(`[getPairingCode] Code not found in DB at all`);
    }
    const [pc] = await db
      .select()
      .from(pairingCodes)
      .where(
        and(
          eq(pairingCodes.code, code),
          eq(pairingCodes.used, false),
          gte(pairingCodes.expiresAt, now)
        )
      );
    return pc;
  }

  async getActivePairingCode(userId: string) {
    const [pc] = await db
      .select()
      .from(pairingCodes)
      .where(
        and(
          eq(pairingCodes.userId, userId),
          eq(pairingCodes.used, false),
          gte(pairingCodes.expiresAt, new Date())
        )
      )
      .orderBy(desc(pairingCodes.expiresAt))
      .limit(1);
    return pc;
  }

  async markPairingCodeUsed(id: number) {
    await db
      .update(pairingCodes)
      .set({ used: true })
      .where(eq(pairingCodes.id, id));
  }

  async getConversationState(phone: string) {
    const [state] = await db
      .select()
      .from(conversationStates)
      .where(eq(conversationStates.phoneNumber, phone));
    return state;
  }

  async upsertConversationState(phone: string, state: string, pendingData?: any) {
    await db
      .insert(conversationStates)
      .values({
        phoneNumber: phone,
        state,
        pendingData: pendingData || null,
        lastMessageAt: new Date(),
      })
      .onConflictDoUpdate({
        target: conversationStates.phoneNumber,
        set: {
          state,
          pendingData: pendingData || null,
          lastMessageAt: new Date(),
        },
      });
  }

  async getSettings(userId: string) {
    const [s] = await db
      .select()
      .from(userSettings)
      .where(eq(userSettings.userId, userId));
    return s;
  }

  async upsertSettings(
    userId: string,
    data: { timezone?: string; defaultCategory?: string }
  ) {
    const [s] = await db
      .insert(userSettings)
      .values({ userId, ...data })
      .onConflictDoUpdate({
        target: userSettings.userId,
        set: data,
      })
      .returning();
    return s;
  }

  async getCategories() {
    return db.select().from(categories);
  }

  async seedCategories() {
    const existing = await db.select().from(categories);
    if (existing.length === 0) {
      for (const name of DEFAULT_CATEGORIES) {
        await db.insert(categories).values({ name }).onConflictDoNothing();
      }
    }
  }
}

export const storage = new DatabaseStorage();
