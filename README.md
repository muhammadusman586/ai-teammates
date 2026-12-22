<div align="center">

<img src="public/logo.svg" alt="AI Teammates logo" width="128" height="128" />

# AI Teammates

AI teammates with a job and a cloud computer of their own.

[![Trigger.dev](https://img.shields.io/badge/Trigger.dev-121317?style=for-the-badge&labelColor=121317&color=41FF54)](https://trigger.dev)
[![Daytona](https://img.shields.io/badge/Daytona-0A0A0A?style=for-the-badge)](https://daytona.io)
[![Clerk](https://img.shields.io/badge/Clerk-6C47FF?style=for-the-badge&logo=clerk&logoColor=white)](https://clerk.com)
[![Neon](https://img.shields.io/badge/Neon-00E599?style=for-the-badge&logo=neon&logoColor=black)](https://neon.com)
[![Vercel](https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://vercel.com)

**[Open the app](https://ai-teammates-pi.vercel.app)** · **[Landing page](https://ai-teammates-landing.vercel.app)**

</div>

---

Most AI assistants are a chat box: they tell you how to do something and leave the doing to you. I wanted agents that work more like coworkers. Each one has a job, its own Linux computer, and the tools to use it, so it runs the command, edits the file or clicks through the app itself.

I built AI Teammates to explore that idea end to end: auth, a real database, durable agent runs, a sandbox per bot, a live view of its desktop, and group chats where bots pass work to each other.

## ✨ Features

- 🧑‍💼 **Teammates with a job**: each bot has a name, a generated face, a job and instructions it keeps in every conversation.
- 🖥️ **A computer per teammate**: a persistent Linux sandbox with a shell, a filesystem and a graphical desktop. Its files stay between conversations.
- 👀 **Live desktop view**: a resizable side panel streams the bot's desktop, so you can watch it move the mouse and type.
- 👥 **Group chats with handoffs**: put two or more bots in one chat, pick who answers each message, and let a bot hand a message to the teammate whose job it is.
- 📎 **Files both ways**: attach up to 5 files (4 MB in total) to a message, and download the files a teammate sends back.
- 🧠 **Memory between chats**: each teammate keeps short notes about lasting facts. You can read, edit or clear them.
- 🔎 **Web search with sources**: up to 3 searches per message, with links to the pages used.
- 💵 **Usage limits**: 5 teammates and 30 messages a day per person, and 300 messages a day for the whole app.
- ♾️ **Durable turns**: every reply runs as a Trigger.dev task, not inside a web request, so long desktop tasks aren't cut off.

## 🧱 Built with

| Product                                | What it does here                                                         |
| -------------------------------------- | ------------------------------------------------------------------------- |
| [**Trigger.dev**](https://trigger.dev) | Runs the durable chat agent and stores each conversation's transcript.    |
| [**Daytona**](https://daytona.io)      | One cloud sandbox per bot: shell, files and a desktop it controls.        |
| [**OpenAI**](https://openai.com)       | The model behind every bot, called through the AI SDK.                    |
| [**Clerk**](https://clerk.com)         | Sign-in and sign-up. Every bot and chat belongs to a Clerk user.          |
| [**Neon**](https://neon.com)           | Serverless Postgres for bots, chats, memory notes and usage.              |
| [**Vercel**](https://vercel.com)       | Hosts the Next.js app.                                                    |

Plus Next.js 16, React 19, AI SDK 7, shadcn/ui on Base UI, AI Elements, Tailwind CSS 4, Drizzle ORM and DiceBear.

## 🔍 How it works

```mermaid
flowchart LR
    U([You]) --> APP

    subgraph Vercel
        APP[Next.js app]
    end

    APP -- auth --> CLERK[Clerk]
    APP -- start session / stream --> AGENT

    subgraph Trigger.dev
        AGENT[chat agent]
    end

    AGENT -- model calls --> OPENAI[OpenAI]
    AGENT -- shell, files, mouse, keyboard --> SANDBOX[Daytona sandboxes]
    APP -- live desktop over noVNC --> SANDBOX

    APP --> DB[(Neon Postgres)]
    AGENT --> DB
```

- **Creating a bot** (`actions/bot.ts`) creates its Daytona sandbox and a direct chat with it in one go. Deleting the bot deletes both.
- **A chat turn** (`trigger/chat.ts`) loads the chat and its members, builds the answering bot's instructions from its job (`trigger/team.ts`), and streams a reply with the computer tools attached (`trigger/computer.ts`). It stops after 25 steps.
- **In a group chat** the composer's picker sends the id of the bot that should answer, and the agent accepts only members of that chat. The bot also gets a `handoff` tool, which gives the rest of the turn to a teammate, with that teammate's instructions and sandbox. A message can be handed off only once, so two bots can't pass it back and forth.
- **The live desktop** (`lib/daytona.ts`) wakes the sandbox and opens a signed noVNC link in an iframe.
- **Files** (`app/api/chats/[chatId]/files`) go straight to the answering bot's sandbox. In a group, only the teammate picked for that message gets them.
- **Memory** (`trigger/memory.ts`) holds up to 50 notes per bot, and one bot never sees another's notes.
- **Ownership** is checked on the server: every action re-checks that the signed-in user owns the chat or bot it touches.

## 📁 Project layout

```
app/(dashboard)/         Sidebar layout, home, and /chats/[chatId]
app/sign-in, sign-up/    Clerk pages
app/api/                 File upload and download
actions/                 Server actions for bots, chats and memory
queries/                 Server-side reads for bots and chats
components/              Chat, bot and group-chat dialogs, desktop panel, avatars, sidebar
db/                      schema.ts (tables and form schemas) and database helpers
lib/                     Daytona client, sandbox files, usage limits and memory rules
trigger/                 chat.ts (agent) and its tools: computer, team, files, memory, web search
tests/                   Node tests, some against a local Postgres
proxy.ts                 Clerk middleware
```

## 🚀 Getting started

You need Node.js and an account with [Clerk](https://clerk.com), [Neon](https://neon.com), [OpenAI](https://platform.openai.com), [Trigger.dev](https://trigger.dev) and [Daytona](https://daytona.io).

**1. Clone and install**

```bash
git clone https://github.com/muhammadusman586/ai-teammates.git
cd ai-teammates
npm install
```

**2. Create `.env.local`**

```bash
# Clerk
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL=/
NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL=/

# Neon: pooled string for the app, direct string for drizzle-kit
DATABASE_URL=
DATABASE_URL_UNPOOLED=
NEON_BRANCH=

# OpenAI
OPENAI_API_KEY=

# Trigger.dev: the development key
TRIGGER_SECRET_KEY=

# Daytona
DAYTONA_API_KEY=
DAYTONA_API_URL=https://app.daytona.io/api
```

**3. Push the schema and run**

```bash
npm run db:push             # create the tables
npm run dev                 # terminal 1: Next.js
npx trigger.dev@4.9.10 dev  # terminal 2: Trigger.dev tasks
```

Open [http://localhost:3000](http://localhost:3000), sign up and create your first teammate.

## 🛠️ Scripts

| Command                       | What it does                          |
| ----------------------------- | ------------------------------------- |
| `npm run dev`                 | Start Next.js in development          |
| `npm run build` / `npm start` | Production build and server           |
| `npm run lint`                | ESLint                                |
| `npm run typecheck`           | `tsc --noEmit`                        |
| `npm test`                    | Tests (some need a local Postgres)    |
| `npm run format`              | Prettier                              |
| `npm run db:push`             | Apply `db/schema.ts` to the database  |
| `npm run db:studio`           | Open Drizzle Studio                   |

`db/schema.ts` is the only source of truth for the database. Change it and run `npm run db:push`; there are no migrations.

## 🚢 Deployment

The app and the agent run in two places.

**The app** runs on Vercel. Add the variables from `.env.local` to the project, then deploy from this folder:

```bash
npx vercel deploy --prod
```

**The agent** runs on Trigger.dev. The live demo uses its free development mode, so teammates only answer while this is running on a computer that is awake:

```bash
npx trigger.dev@4.9.10 dev
```

In this mode the app on Vercel needs the **development** `TRIGGER_SECRET_KEY` and `TRIGGER_PREVIEW_BRANCH=default`.

For an agent that is always on, run `npx trigger.dev@4.9.10 deploy`, give the app the **production** key, and add `DATABASE_URL`, `OPENAI_API_KEY`, `DAYTONA_API_KEY` and `DAYTONA_API_URL` to the production environment in Trigger.dev.
