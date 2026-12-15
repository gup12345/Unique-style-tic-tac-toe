import { sql } from "drizzle-orm";
import { Dashboard } from "@/components/dashboard";
import { db } from "@/db";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  await db.execute(sql`select 1`);
  return <Dashboard />;
}
