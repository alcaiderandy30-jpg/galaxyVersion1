import { relations } from 'drizzle-orm';
import {
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type {
  SavedWorldControlsSnapshot,
  SavedWorldMetricsSnapshot,
} from '../life/worldSnapshots.ts';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const worlds = pgTable('worlds', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  biome: text('biome').notNull(),
  seed: integer('seed').notNull(),
  notes: text('notes').notNull().default(''),
  controls: jsonb('controls').$type<SavedWorldControlsSnapshot>().notNull(),
  metrics: jsonb('metrics').$type<SavedWorldMetricsSnapshot>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  worlds: many(worlds),
}));

export const worldsRelations = relations(worlds, ({ one }) => ({
  owner: one(users, {
    fields: [worlds.userId],
    references: [users.id],
  }),
}));
