import { and, desc, eq, gte, ne, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { arenaUsers, gameInvites, matches } from "@/db/schema";
import { getSessionUserId } from "@/lib/auth";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in to use online play." }, { status: 401 });

  const [incomingRows, outgoingRows, activeMatches] = await Promise.all([
    db
      .select({
        id: gameInvites.id,
        createdAt: gameInvites.createdAt,
        playerId: arenaUsers.id,
        username: arenaUsers.username,
        displayName: arenaUsers.displayName,
        avatarUrl: arenaUsers.avatarUrl,
      })
      .from(gameInvites)
      .innerJoin(arenaUsers, eq(gameInvites.inviterId, arenaUsers.id))
      .where(and(eq(gameInvites.inviteeId, userId), eq(gameInvites.status, "pending")))
      .orderBy(desc(gameInvites.createdAt)),
    db
      .select({
        id: gameInvites.id,
        createdAt: gameInvites.createdAt,
        playerId: arenaUsers.id,
        username: arenaUsers.username,
        displayName: arenaUsers.displayName,
        avatarUrl: arenaUsers.avatarUrl,
      })
      .from(gameInvites)
      .innerJoin(arenaUsers, eq(gameInvites.inviteeId, arenaUsers.id))
      .where(and(eq(gameInvites.inviterId, userId), eq(gameInvites.status, "pending")))
      .orderBy(desc(gameInvites.createdAt)),
    db
      .select()
      .from(matches)
      .where(and(eq(matches.status, "active"), or(eq(matches.playerXId, userId), eq(matches.playerOId, userId))))
      .orderBy(desc(matches.updatedAt)),
  ]);

  const playerIds = Array.from(new Set(activeMatches.flatMap((match) => [match.playerXId, match.playerOId])));
  const matchPlayers = playerIds.length
    ? await db
        .select({ id: arenaUsers.id, username: arenaUsers.username, displayName: arenaUsers.displayName, avatarUrl: arenaUsers.avatarUrl })
        .from(arenaUsers)
        .where(or(...playerIds.map((id) => eq(arenaUsers.id, id))))
    : [];
  const playerMap = new Map(matchPlayers.map((player) => [player.id, player]));

  return NextResponse.json({
    incoming: incomingRows.map((row) => ({ id: row.id, createdAt: row.createdAt, player: { id: row.playerId, username: row.username, displayName: row.displayName, avatarUrl: row.avatarUrl } })),
    outgoing: outgoingRows.map((row) => ({ id: row.id, createdAt: row.createdAt, player: { id: row.playerId, username: row.username, displayName: row.displayName, avatarUrl: row.avatarUrl } })),
    activeMatches: activeMatches.map((match) => ({
      id: match.id,
      playerXId: match.playerXId,
      playerOId: match.playerOId,
      currentTurnId: match.currentTurnId,
      playerX: playerMap.get(match.playerXId) ?? null,
      playerO: playerMap.get(match.playerOId) ?? null,
    })),
  });
}

export async function POST(request: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in to use online play." }, { status: 401 });

  let body: { action?: string; targetId?: string; inviteId?: string; response?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Please send a valid request." }, { status: 400 });
  }

  if (body.action === "challenge" || body.action === "matchmake") {
    let targetId = body.targetId;
    let opponent: typeof arenaUsers.$inferSelect | undefined;

    if (body.action === "matchmake") {
      const cutoff = new Date(Date.now() - 90_000);
      const candidates = await db
        .select()
        .from(arenaUsers)
        .where(and(ne(arenaUsers.id, userId), gte(arenaUsers.lastSeenAt, cutoff)))
        .orderBy(desc(arenaUsers.lastSeenAt))
        .limit(12);
      opponent = candidates[0];
      targetId = opponent?.id;
      if (!opponent) {
        return NextResponse.json({ error: "No explorers are online just yet. Try inviting someone from the player list." }, { status: 404 });
      }
    } else if (!targetId || targetId === userId) {
      return NextResponse.json({ error: "Choose another player to challenge." }, { status: 400 });
    }

    if (!targetId) return NextResponse.json({ error: "Choose another player to challenge." }, { status: 400 });
    if (!opponent) {
      const [foundOpponent] = await db.select().from(arenaUsers).where(eq(arenaUsers.id, targetId)).limit(1);
      opponent = foundOpponent;
    }
    if (!opponent) return NextResponse.json({ error: "That player could not be found." }, { status: 404 });

    const [alreadyWaiting] = await db
      .select({ id: gameInvites.id })
      .from(gameInvites)
      .where(and(eq(gameInvites.inviterId, userId), eq(gameInvites.inviteeId, targetId), eq(gameInvites.status, "pending")))
      .limit(1);
    if (alreadyWaiting) return NextResponse.json({ error: "Your challenge is already waiting for a reply." }, { status: 409 });

    const [invitation] = await db
      .insert(gameInvites)
      .values({ inviterId: userId, inviteeId: targetId, status: "pending" })
      .returning({ id: gameInvites.id, createdAt: gameInvites.createdAt });
    return NextResponse.json({ invitation, opponent: { id: opponent.id, username: opponent.username, displayName: opponent.displayName } }, { status: 201 });
  }

  if (body.action === "respond") {
    if (!body.inviteId || (body.response !== "accept" && body.response !== "decline")) {
      return NextResponse.json({ error: "Choose accept or decline for this invite." }, { status: 400 });
    }

    const result = await db.transaction(async (tx) => {
      const [invite] = await tx
        .select()
        .from(gameInvites)
        .where(and(eq(gameInvites.id, body.inviteId!), eq(gameInvites.inviteeId, userId), eq(gameInvites.status, "pending")))
        .for("update")
        .limit(1);
      if (!invite) return { error: "This challenge is no longer waiting.", status: 404 as const };

      if (body.response === "decline") {
        await tx.update(gameInvites).set({ status: "declined" }).where(eq(gameInvites.id, invite.id));
        return { declined: true };
      }

      const [match] = await tx
        .insert(matches)
        .values({ playerXId: invite.inviterId, playerOId: invite.inviteeId, currentTurnId: invite.inviterId })
        .returning();
      await tx.update(gameInvites).set({ status: "accepted", matchId: match.id }).where(eq(gameInvites.id, invite.id));
      return { match };
    });

    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json(result);
  }

  return NextResponse.json({ error: "Unknown invite action." }, { status: 400 });
}
