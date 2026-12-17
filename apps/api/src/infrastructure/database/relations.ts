import { relations } from "drizzle-orm";
import { profiles, projects } from "./schema";

export const profilesRelations = relations(profiles, ({ many }) => ({
  projects: many(projects),
}));

export const projectsRelations = relations(projects, ({ one }) => ({
  owner: one(profiles, { fields: [projects.ownerId], references: [profiles.id] }),
}));
