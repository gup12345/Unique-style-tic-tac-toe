import { and, desc, eq, ilike, ne, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { arenaUsers, friendships } from "@/db/schema";
import { getSessionUserId } from "@/lib/auth";

export async function GET(request: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in to discover players." }, { status: 401 });

  const query = new URL(request.url).searchParams.get("q")?.trim().replace(/^@/, "").slice(0, 40) ?? "";
  await db.update(arenaUsers).set({ lastSeenAt: new Date() }).where(eq(arenaUsers.id, userId));

  const [relations, playerRows] = await Promise.all([
    db
      .select()
      .from(friendships)
      .where(or(eq(friendships.requesterId, userId), eq(friendships.addresseeId, userId))),
    db
      .select({
        id: arenaUsers.id,
        username: arenaUsers.username,
        displayName: arenaUsers.displayName,
        avatarUrl: arenaUsers.avatarUrl,
        wins: arenaUsers.wins,
        lastSeenAt: arenaUsers.lastSeenAt,
      })
      .from(arenaUsers)
      .where(
        query
          ? and(
              ne(arenaUsers.id, userId),
              or(
                ilike(arenaUsers.username, `%${query}%`),
                ilike(arenaUsers.displayName, `%${query}%`),
              ),
            )
          : ne(arenaUsers.id, userId),
      )
      .orderBy(desc(arenaUsers.lastSeenAt))
      .limit(query ? 40 : 16),
  ]);

  const relatedIds = Array.from(
    new Set(
      relations
        .filter((relation) => relation.status === "accepted" || (relation.status === "pending" && relation.addresseeId === userId))
        .map((relation) => (relation.requesterId === userId ? relation.addresseeId : relation.requesterId)),
    ),
  );
  const relatedRows = relatedIds.length
    ? await db
        .select({
          id: arenaUsers.id,
          username: arenaUsers.username,
          displayName: arenaUsers.displayName,
          avatarUrl: arenaUsers.avatarUrl,
          wins: arenaUsers.wins,
          lastSeenAt: arenaUsers.lastSeenAt,
        })
        .from(arenaUsers)
        .where(or(...relatedIds.map((id) => eq(arenaUsers.id, id))))
    : [];

  const formatPlayer = (player: (typeof playerRows)[number] | (typeof relatedRows)[number]) => {
    const relation = relations.find(
      (item) =>
        (item.requesterId === userId && item.addresseeId === player.id) ||
        (item.addresseeId === userId && item.requesterId === player.id),
    );
    const relationship =
      relation?.status === "accepted"
        ? "friend"
        : relation?.status === "pending"
          ? relation.requesterId === userId
            ? "sent"
            : "received"
          : "none";

    return {
      id: player.id,
      username: player.username,
      displayName: player.displayName,
      avatarUrl: player.avatarUrl,
      wins: player.wins,
      lastSeenAt: player.lastSeenAt,
      online: Date.now() - new Date(player.lastSeenAt).getTime() < 90_000,
      relationship,
      friendshipId: relation?.id ?? null,
    };
  };

  const formattedRelated = relatedRows.map(formatPlayer);
  const friends = formattedRelated.filter((player) => player.relationship === "friend");
  const incomingRequests = formattedRelated
    .filter((player) => player.relationship === "received")
    .map((player) => ({ ...player, friendshipId: player.friendshipId as string }));

  return NextResponse.json({
    players: playerRows.map(formatPlayer),
    friends,
    incomingRequests,
  });
}
