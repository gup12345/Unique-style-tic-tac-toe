import { and, eq, inArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { arenaUsers, matches, type BoardCell } from "@/db/schema";
import { getSessionUserId } from "@/lib/auth";

type RouteContext = { params: Promise<{ id: string }> };
const winningLines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export async function GET(_request: Request, context: RouteContext) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in to open this match." }, { status: 401 });

  const { id } = await context.params;
  const [match] = await db.select().from(matches).where(eq(matches.id, id)).limit(1);
  if (!match) return NextResponse.json({ error: "Match not found." }, { status: 404 });
  if (match.playerXId !== userId && match.playerOId !== userId) {
    return NextResponse.json({ error: "This match belongs to another lobby." }, { status: 403 });
  }

  const players = await db
    .select({ id: arenaUsers.id, username: arenaUsers.username, displayName: arenaUsers.displayName, avatarUrl: arenaUsers.avatarUrl })
    .from(arenaUsers)
    .where(inArray(arenaUsers.id, [match.playerXId, match.playerOId]));
  const playerMap = new Map(players.map((player) => [player.id, player]));

  return NextResponse.json({
    match,
    players: {
      x: playerMap.get(match.playerXId) ?? null,
      o: playerMap.get(match.playerOId) ?? null,
    },
  });
}

export async function POST(request: Request, context: RouteContext) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in to play online." }, { status: 401 });

  const { id } = await context.params;
  let body: { action?: string; cell?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Please send a valid move." }, { status: 400 });
  }
  if (body.action !== "move" || !Number.isInteger(body.cell) || body.cell! < 0 || body.cell! > 8) {
    return NextResponse.json({ error: "Choose an empty square on the board." }, { status: 400 });
  }

  const result = await db.transaction(async (tx) => {
    const [match] = await tx.select().from(matches).where(eq(matches.id, id)).for("update").limit(1);
    if (!match) return { error: "Match not found.", status: 404 as const };
    if (match.playerXId !== userId && match.playerOId !== userId) {
      return { error: "This match belongs to another lobby.", status: 403 as const };
    }
    if (match.status !== "active") return { error: "This match has already finished.", status: 409 as const };
    if (match.currentTurnId !== userId) return { error: "It is the other explorer's turn.", status: 409 as const };

    const board = [...match.board] as BoardCell[];
    if (board[body.cell!] !== null) return { error: "That square is already taken.", status: 409 as const };

    const mark: BoardCell = match.playerXId === userId ? "X" : "O";
    board[body.cell!] = mark;
    const hasWinner = winningLines.some(([a, b, c]) => board[a] !== null && board[a] === board[b] && board[b] === board[c]);
    const isDraw = !hasWinner && board.every((cell) => cell !== null);
    const nextStatus = hasWinner || isDraw ? "finished" : "active";
    const opponentId = match.playerXId === userId ? match.playerOId : match.playerXId;

    const [updatedMatch] = await tx
      .update(matches)
      .set({
        board,
        status: nextStatus,
        winnerId: hasWinner ? userId : null,
        currentTurnId: nextStatus === "active" ? opponentId : userId,
        updatedAt: new Date(),
      })
      .where(eq(matches.id, match.id))
      .returning();

    if (hasWinner) {
      await tx.update(arenaUsers).set({ wins: sql`${arenaUsers.wins} + 1` }).where(eq(arenaUsers.id, userId));
      await tx.update(arenaUsers).set({ losses: sql`${arenaUsers.losses} + 1` }).where(eq(arenaUsers.id, opponentId));
    } else if (isDraw) {
      await tx.update(arenaUsers).set({ draws: sql`${arenaUsers.draws} + 1` }).where(inArray(arenaUsers.id, [userId, opponentId]));
    }

    return { match: updatedMatch };
  });

  if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json(result);
}
