import { and, eq, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { arenaUsers, friendships } from "@/db/schema";
import { getSessionUserId } from "@/lib/auth";

export async function POST(request: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in to connect with players." }, { status: 401 });

  let body: { action?: string; targetId?: string; friendshipId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Please send a valid request." }, { status: 400 });
  }

  if (body.action === "request") {
    const targetId = body.targetId;
    if (!targetId || targetId === userId) {
      return NextResponse.json({ error: "Choose another player to add." }, { status: 400 });
    }

    const [target] = await db.select({ id: arenaUsers.id }).from(arenaUsers).where(eq(arenaUsers.id, targetId)).limit(1);
    if (!target) return NextResponse.json({ error: "That player could not be found." }, { status: 404 });

    const [existing] = await db
      .select()
      .from(friendships)
      .where(
        or(
          and(eq(friendships.requesterId, userId), eq(friendships.addresseeId, targetId)),
          and(eq(friendships.requesterId, targetId), eq(friendships.addresseeId, userId)),
        ),
      )
      .limit(1);

    if (existing?.status === "accepted") return NextResponse.json({ ok: true, message: "You are already friends." });
    if (existing?.status === "pending") {
      return NextResponse.json({ error: "A friend request is already waiting." }, { status: 409 });
    }
    if (existing) {
      await db.delete(friendships).where(eq(friendships.id, existing.id));
    }

    await db.insert(friendships).values({ requesterId: userId, addresseeId: targetId, status: "pending" });
    return NextResponse.json({ ok: true, message: "Friend request sent." }, { status: 201 });
  }

  if (body.action === "accept" || body.action === "decline") {
    if (!body.friendshipId) return NextResponse.json({ error: "Friend request not found." }, { status: 400 });

    const [requestRow] = await db
      .select({ id: friendships.id })
      .from(friendships)
      .where(
        and(
          eq(friendships.id, body.friendshipId),
          eq(friendships.addresseeId, userId),
          eq(friendships.status, "pending"),
        ),
      )
      .limit(1);
    if (!requestRow) return NextResponse.json({ error: "This request is no longer available." }, { status: 404 });

    if (body.action === "decline") {
      await db.delete(friendships).where(eq(friendships.id, requestRow.id));
    } else {
      await db.update(friendships).set({ status: "accepted" }).where(eq(friendships.id, requestRow.id));
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown friend action." }, { status: 400 });
}
