import { PROJECT_STATUSES, ROLES } from "@saas/shared";
import { pgEnum } from "drizzle-orm/pg-core";

export const appRole = pgEnum("app_role", ROLES);
export const projectStatus = pgEnum("project_status", PROJECT_STATUSES);
export const webhookEventStatus = pgEnum("webhook_event_status", ["pending", "processed", "failed", "ignored"]);
