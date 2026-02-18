# Financeiro WhatsApp

## Overview
Full-stack financial tracking application that lets users record income/expenses via WhatsApp messages or a web panel. Built with Express + React + PostgreSQL + Drizzle ORM.

## Architecture
- **Frontend**: React + Vite + Tailwind CSS + shadcn/ui + Recharts
- **Backend**: Express.js + TypeScript
- **Database**: PostgreSQL (Replit) with Drizzle ORM
- **Auth**: Replit Auth (OpenID Connect)
- **WhatsApp**: Cloud API (Meta) webhooks

## Project Structure
```
client/src/
  pages/         - Landing, Dashboard, Transactions, WhatsApp Link, Settings
  components/    - AppSidebar, ThemeProvider, ThemeToggle, UI components
  hooks/         - use-auth, use-toast, use-mobile
  lib/           - queryClient, utils, auth-utils

server/
  index.ts       - Express server setup
  routes.ts      - All API routes + WhatsApp webhook
  storage.ts     - DatabaseStorage (IStorage interface)
  db.ts          - Drizzle + pg Pool
  whatsapp-parser.ts - Deterministic message parser
  whatsapp-api.ts    - WhatsApp Cloud API helpers
  replit_integrations/auth/ - Replit Auth module

shared/
  schema.ts      - Drizzle tables, Zod schemas, types
  models/auth.ts - Users + sessions tables
```

## Key Features
- Register transactions via WhatsApp text messages
- Deterministic message parser (not AI-based)
- Conversation state machine for missing fields
- WhatsApp commands: SALDO, GASTOS HOJE, RESUMO MÊS, CATEGORIAS MÊS, ÚLTIMAS 5, APAGAR ÚLTIMA, CORRIGIR ÚLTIMA
- Phone linking via pairing codes
- Web dashboard with charts (Recharts)
- Full CRUD for transactions with filters
- Dark/light mode toggle

## Environment Variables (Secrets)
- SESSION_SECRET - Session encryption
- WHATSAPP_TOKEN - Meta API access token
- WHATSAPP_PHONE_NUMBER_ID - Phone number ID
- WHATSAPP_VERIFY_TOKEN - Webhook verification token
- WHATSAPP_APP_SECRET - HMAC signature verification

## Database
PostgreSQL with tables: users, sessions, transactions, whatsapp_links, pairing_codes, conversation_states, user_settings, categories

## Running
- `npm run dev` - Development server (port 5000)
- `npm run db:push` - Push schema changes to DB

## User Preferences
- Language: Portuguese (pt-BR)
- Timezone default: America/Cuiaba
- Currency: BRL (R$)
