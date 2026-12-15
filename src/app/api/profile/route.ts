import { and, eq, ne } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { arenaUsers } from "@/db/schema";
import { getSessionUserId } from "@/lib/auth";

export async function PATCH(request: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in to update your profile." }, { status: 401 });

  let body: { username?: string; displayName?: string; avatarUrl?: string | null };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Please send a valid request." }, { status: 400 });
  }

  const username = body.username?.trim().replace(/^@/, "").toLowerCase() ?? "";
  const displayName = body.displayName?.trim() ?? "";
  const avatarUrl = body.avatarUrl ?? null;

  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    return NextResponse.json({ error: "Username must be 3–20 characters using letters, numbers, or underscores." }, { status: 400 });
  }
  if (!displayName || displayName.length > 60) {
    return NextResponse.json({ error: "Display name must be between 1 and 60 characters." }, { status: 400 });
  }
  if (avatarUrl && (!/^data:image\/(png|jpeg|webp|gif);base64,/i.test(avatarUrl) || avatarUrl.length > 2_100_000)) {
    return NextResponse.json({ error: "Choose a JPG, PNG, GIF, or WebP image under 1.5 MB." }, { status: 400 });
  }

  const [existing] = await db
    .select({ id: arenaUsers.id })
    .from(arenaUsers)
    .where(and(eq(arenaUsers.username, username), ne(arenaUsers.id, userId)))
    .limit(1);
  if (existing) return NextResponse.json({ error: "That username is already taken." }, { status: 409 });

  const [user] = await db
    .update(arenaUsers)
    .set({ username, displayName, avatarUrl, lastSeenAt: new Date() })
    .where(eq(arenaUsers.id, userId))
    .returning({
      id: arenaUsers.id,
      email: arenaUsers.email,
      username: arenaUsers.username,
      displayName: arenaUsers.displayName,
      avatarUrl: arenaUsers.avatarUrl,
      wins: arenaUsers.wins,
      losses: arenaUsers.losses,
      draws: arenaUsers.draws,
      lastSeenAt: arenaUsers.lastSeenAt,
    });

  return NextResponse.json({ user });
}