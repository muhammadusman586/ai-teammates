import { nanoid } from "nanoid";
import { relations, sql } from "drizzle-orm";
import { check, index, pgEnum, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const bots = pgTable(
  "bots",
  {
    id: text()
      .primaryKey()
      .$defaultFn(() => nanoid()),
    userId: text("user_id").notNull(), // Clerk user id
    name: text().notNull(),
    avatar: text()
      .notNull()
      .$defaultFn(() => nanoid()), // seed for the bot's generated face
    job: text().notNull(), // what the bot is for, in a phrase
    instructions: text(), // how it should go about the job
    sandboxId: text("sandbox_id"), // Daytona sandbox id, created and deleted with the bot
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("bots_user_id_idx").on(t.userId)]
);

// Only user-editable fields; userId comes from the session, never the client
export const insertBotSchema = createInsertSchema(bots, {
  name: (s) => s.trim().min(1, "Give your teammate a name.").max(50, "Keep the name to 50 characters or fewer."),
  avatar: (s) => s.max(64, "Pick another face.").regex(/^[A-Za-z0-9_-]+$/, "Pick another face.").optional(),
  job: (s) => s.trim().min(1, "Describe the job in a few words.").max(200, "Keep the job to 200 characters or fewer."),
  instructions: (s) => s.max(4000, "Keep the instructions under 4,000 characters."),
}).pick({ name: true, avatar: true, job: true, instructions: true });

export const chatKind = pgEnum("chat_kind", ["direct", "group"]);

export const chats = pgTable(
  "chats",
  {
    id: text()
      .primaryKey()
      .$defaultFn(() => nanoid()),
    userId: text("user_id").notNull(), // Clerk user id
    kind: chatKind().notNull().default("direct"),
    name: text(), // null for direct chats, which use the bot's name
    lastMessagePreview: text("last_message_preview"),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("chats_user_id_idx").on(t.userId)]
);

// A schema, not a refinement, so the nullable name column becomes required for groups
export const insertGroupChatSchema = createInsertSchema(chats, {
  name: z.string().trim().min(1, "Name is required.").max(50),
})
  .pick({ name: true })
  .extend({
    botIds: z
      .array(z.string())
      .min(2, "Pick at least two teammates.")
      .refine((ids) => new Set(ids).size === ids.length, "Each teammate can only be added once."),
  });

export const chatMembers = pgTable(
  "chat_members",
  {
    chatId: text("chat_id")
      .notNull()
      .references(() => chats.id, { onDelete: "cascade" }),
    botId: text("bot_id")
      .notNull()
      .references(() => bots.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.chatId, t.botId] }), index("chat_members_bot_id_idx").on(t.botId)]
);

export const botMemories = pgTable(
  "bot_memories",
  {
    id: text()
      .primaryKey()
      .$defaultFn(() => nanoid()),
    botId: text("bot_id")
      .notNull()
      .references(() => bots.id, { onDelete: "cascade" }),
    text: text().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("bot_memories_bot_id_idx").on(t.botId),
    check("bot_memories_text_length", sql`char_length(${t.text}) between 1 and 200`),
  ]
);

export const botsRelations = relations(bots, ({ many }) => ({
  memberships: many(chatMembers),
  memories: many(botMemories),
}));

export const botMemoriesRelations = relations(botMemories, ({ one }) => ({
  bot: one(bots, { fields: [botMemories.botId], references: [bots.id] }),
}));

export const chatsRelations = relations(chats, ({ many }) => ({
  members: many(chatMembers),
}));

export const chatMembersRelations = relations(chatMembers, ({ one }) => ({
  chat: one(chats, { fields: [chatMembers.chatId], references: [chats.id] }),
  bot: one(bots, { fields: [chatMembers.botId], references: [bots.id] }),
}));

export const messageUsage = pgTable(
  "message_usage",
  {
    id: text().primaryKey().$defaultFn(() => nanoid()),
    userId: text("user_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("message_usage_created_at_idx").on(t.createdAt)]
);
