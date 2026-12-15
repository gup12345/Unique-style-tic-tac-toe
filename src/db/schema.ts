import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export type BoardCell = "X" | "O" | null;

export const arenaUsers = pgTable(
  "arena_users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: varchar("email", { length: 255 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    username: varchar("username", { length: 24 }).notNull(),
    displayName: varchar("display_name", { length: 60 }).notNull(),
    avatarUrl: text("avatar_url"),
    wins: integer("wins").notNull().default(0),
    losses: integer("losses").notNull().default(0),
    draws: integer("draws").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("arena_users_email_unique").on(table.email),
    uniqueIndex("arena_users_username_unique").on(table.username),
    index("arena_users_last_seen_idx").on(table.lastSeenAt),
  ],
);

export const friendships = pgTable(
  "friendships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requesterId: uuid("requester_id")
      .notNull()
      .references(() => arenaUsers.id, { onDelete: "cascade" }),
    addresseeId: uuid("addressee_id")
      .notNull()
      .references(() => arenaUsers.id, { onDelete: "cascade" }),
    status: varchar("status", { length: 16 }).notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("friendships_pair_unique").on(table.requesterId, table.addresseeId),
    index("friendships_requester_idx").on(table.requesterId),
    index("friendships_addressee_idx").on(table.addresseeId),
  ],
);

export const matches = pgTable(
  "matches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    playerXId: uuid("player_x_id")
      .notNull()
      .references(() => arenaUsers.id, { onDelete: "cascade" }),
    playerOId: uuid("player_o_id")
      .notNull()
      .references(() => arenaUsers.id, { onDelete: "cascade" }),
    board: jsonb("board")
      .$type<BoardCell[]>()
      .notNull()
      .default([null, null, null, null, null, null, null, null, null]),
    currentTurnId: uuid("current_turn_id")
      .notNull()
      .references(() => arenaUsers.id, { onDelete: "cascade" }),
    winnerId: uuid("winner_id").references(() => arenaUsers.id, { onDelete: "set null" }),
    status: varchar("status", { length: 16 }).notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("matches_player_x_idx").on(table.playerXId),
    index("matches_player_o_idx").on(table.playerOId),
    index("matches_status_idx").on(table.status),
  ],
);

export const gameInvites = pgTable(
  "game_invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    inviterId: uuid("inviter_id")
      .notNull()
      .references(() => arenaUsers.id, { onDelete: "cascade" }),
    inviteeId: uuid("invitee_id")
      .notNull()
      .references(() => arenaUsers.id, { onDelete: "cascade" }),
    status: varchar("status", { length: 16 }).notNull().default("pending"),
    matchId: uuid("match_id").references(() => matches.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("game_invites_inviter_idx").on(table.inviterId),
    index("game_invites_invitee_idx").on(table.inviteeId),
    index("game_invites_status_idx").on(table.status),
  ],
);
