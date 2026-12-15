import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { arenaUsers } from "@/db/schema";
import { clearSession, getSessionUserId, hashPassword, setSession, verifyPassword } from "@/lib/auth";

function publicUser(user: typeof arenaUsers.$inferSelect) {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    wins: user.wins,
    losses: user.losses,
    draws: user.draws,
    lastSeenAt: user.lastSeenAt,
  };
}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ user: null });

  const [user] = await db.select().from(arenaUsers).where(eq(arenaUsers.id, userId)).limit(1);
  if (!user) {
    await clearSession();
    return NextResponse.json({ user: null });
  }

  await db.update(arenaUsers).set({ lastSeenAt: new Date() }).where(eq(arenaUsers.id, userId));
  return NextResponse.json({ user: publicUser(user) });
}

export async function POST(request: Request) {
  let body: { action?: string; email?: string; password?: string; username?: string; displayName?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Please send a valid request." }, { status: 400 });
  }

  if (body.action === "logout") {
    await clearSession();
    return NextResponse.json({ ok: true });
  }

  const email = body.email?.trim().toLowerCase() ?? "";
  const password = body.password ?? "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (password.length < 8 || password.length > 128) {
    return NextResponse.json({ error: "Password must be between 8 and 128 characters." }, { status: 400 });
  }

  if (body.action === "register") {
    const username = body.username?.trim().replace(/^@/, "").toLowerCase() ?? "";
    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
      return NextResponse.json(
        { error: "Username must be 3–20 characters using letters, numbers, or underscores." },
        { status: 400 },
      );
    }

    const [existing] = await db
      .select({ id: arenaUsers.id })
      .from(arenaUsers)
      .where(eq(arenaUsers.email, email))
      .limit(1);
    if (existing) return NextResponse.json({ error: "That email is already registered." }, { status: 409 });

    const displayName = body.displayName?.trim().slice(0, 60) || username;
    try {
      const [user] = await db
        .insert(arenaUsers)
        .values({ email, passwordHash: await hashPassword(password), username, displayName })
        .returning();
      await setSession(user.id);
      return NextResponse.json({ user: publicUser(user) }, { status: 201 });
    } catch (error) {
      if (error instanceof Error && error.message.toLowerCase().includes("unique")) {
        return NextResponse.json({ error: "That username is already taken." }, { status: 409 });
      }
      throw error;
    }
  }

  if (body.action === "login") {
    const [user] = await db.select().from(arenaUsers).where(eq(arenaUsers.email, email)).limit(1);
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return NextResponse.json({ error: "Email or password doesn't match." }, { status: 401 });
    }

    await db.update(arenaUsers).set({ lastSeenAt: new Date() }).where(eq(arenaUsers.id, user.id));
    await setSession(user.id);
    return NextResponse.json({ user: publicUser(user) });
  }

  return NextResponse.json({ error: "Choose sign in or create account." }, { status: 400 });
}
