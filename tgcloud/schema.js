import { table, integer, text } from "sdk/db";
export const records = table("orders_dot_v1", {
  id: text("id").primaryKey(),
  rev: integer("rev").notNull(),
  body: text("body").notNull(),
});
