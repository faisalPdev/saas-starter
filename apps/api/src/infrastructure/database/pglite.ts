import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { type Database, schema } from "./client";

/**
 * Drizzle over PGlite (in-process Postgres). Used by the integration tests;
 * never imported by the Worker entry, so it is not part of the deployed bundle.
 */
export const createPgliteDatabase = (client: PGlite): Database => drizzle({ client, schema }) as unknown as Database;
