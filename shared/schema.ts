import { sql, relations } from "drizzle-orm";
import {
  pgTable,
  text,
  varchar,
  timestamp,
  decimal,
  boolean,
  integer,
  jsonb,
  index,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export * from "./models/auth";
import { users } from "./models/auth";

export const TRANSACTION_TYPES = ["INCOME", "EXPENSE"] as const;
export const PAYMENT_METHODS = [
  "PIX",
  "DEBITO",
  "CREDITO",
  "DINHEIRO",
  "TRANSFERENCIA",
  "BOLETO",
  "OUTRO",
] as const;
export const ENTRY_SOURCES = [
  "whatsapp_text",
  "whatsapp_audio",
  "whatsapp_image",
  "web_manual",
] as const;

export const DEFAULT_CATEGORIES = [
  "Alimentação",
  "Transporte",
  "Moradia",
  "Saúde",
  "Educação",
  "Lazer",
  "Compras",
  "Assinaturas",
  "Impostos/Taxas",
  "Investimentos",
  "Serviços",
  "Salário",
  "Freelance",
  "Outros",
];

export const categories = pgTable("categories", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  name: text("name").notNull().unique(),
  icon: text("icon"),
});

export const transactions = pgTable(
  "transactions",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    userId: varchar("user_id")
      .notNull()
      .references(() => users.id),
    type: text("type", { enum: TRANSACTION_TYPES }).notNull(),
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    date: timestamp("date").notNull().defaultNow(),
    title: text("title").notNull(),
    description: text("description"),
    category: text("category").notNull().default("Outros"),
    paymentMethod: text("payment_method", { enum: PAYMENT_METHODS })
      .notNull()
      .default("OUTRO"),
    source: text("source", { enum: ENTRY_SOURCES })
      .notNull()
      .default("web_manual"),
    attachments: text("attachments").array(),
    confidence: decimal("confidence", { precision: 3, scale: 2 }),
    needsConfirmation: boolean("needs_confirmation").default(false),
    createdAt: timestamp("created_at").defaultNow(),
  },
  (table) => [
    index("idx_transactions_user_id").on(table.userId),
    index("idx_transactions_date").on(table.date),
  ]
);

export const whatsappLinks = pgTable("whatsapp_links", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  userId: varchar("user_id")
    .notNull()
    .references(() => users.id),
  phoneNumber: text("phone_number").notNull().unique(),
  linkedAt: timestamp("linked_at").defaultNow(),
});

export const pairingCodes = pgTable("pairing_codes", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  userId: varchar("user_id")
    .notNull()
    .references(() => users.id),
  code: text("code").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  used: boolean("used").default(false),
});

export const conversationStates = pgTable("conversation_states", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  phoneNumber: text("phone_number").notNull().unique(),
  state: text("state").notNull().default("idle"),
  pendingData: jsonb("pending_data"),
  lastMessageAt: timestamp("last_message_at").defaultNow(),
});

export const userSettings = pgTable("user_settings", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  userId: varchar("user_id")
    .notNull()
    .unique()
    .references(() => users.id),
  timezone: text("timezone").notNull().default("America/Cuiaba"),
  defaultCategory: text("default_category").default("Outros"),
});

export const transactionsRelations = relations(transactions, ({ one }) => ({
  user: one(users, {
    fields: [transactions.userId],
    references: [users.id],
  }),
}));

export const whatsappLinksRelations = relations(whatsappLinks, ({ one }) => ({
  user: one(users, {
    fields: [whatsappLinks.userId],
    references: [users.id],
  }),
}));

export const insertTransactionSchema = createInsertSchema(transactions).omit({
  id: true,
  createdAt: true,
});

export const insertManualTransactionSchema = z.object({
  type: z.enum(TRANSACTION_TYPES),
  amount: z.string().refine((v) => !isNaN(parseFloat(v)) && parseFloat(v) > 0, {
    message: "Valor deve ser positivo",
  }),
  date: z.string(),
  title: z.string().min(1, "Título é obrigatório"),
  description: z.string().optional(),
  category: z.string().min(1),
  paymentMethod: z.enum(PAYMENT_METHODS),
});

export type Transaction = typeof transactions.$inferSelect;
export type InsertTransaction = typeof transactions.$inferInsert;
export type WhatsappLink = typeof whatsappLinks.$inferSelect;
export type PairingCode = typeof pairingCodes.$inferSelect;
export type ConversationState = typeof conversationStates.$inferSelect;
export type UserSettings = typeof userSettings.$inferSelect;
export type Category = typeof categories.$inferSelect;
