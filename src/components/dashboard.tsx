"use client";

import Image from "next/image";
import {
  ArrowRight,
  Bell,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  Compass,
  Crown,
  Gamepad2,
  Globe2,
  Heart,
  ImagePlus,
  LockKeyhole,
  LogIn,
  LogOut,
  Mail,
  Menu,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  UserPlus,
  UserRound,
  Users,
  X,
  Zap,
  Loader2,
  Eye,
  EyeOff,
  CheckCheck,
  Star,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, FormEvent, ReactNode } from "react";

type Mark = "X" | "O" | null;
type AuthMode = "login" | "register";
type NavKey = "overview" | "arena" | "players" | "friends" | "profile";
type SceneKey = "canyon" | "dunes" | "cosmos";
type Relationship = "none" | "friend" | "sent" | "received";

type UserRecord = {
  id: string;
  email: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  wins: number;
  losses: number;
  draws: number;
  lastSeenAt?: string;
};

type Player = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  wins: number;
  lastSeenAt: string;
  online: boolean;
  relationship: Relationship;
  friendshipId: string | null;
};

type FriendRequest = Player & { friendshipId: string };
type Invite = { id: string; createdAt: string; player: Pick<Player, "id" | "username" | "displayName" | "avatarUrl"> };
type MatchPerson = Pick<Player, "id" | "username" | "displayName" | "avatarUrl">;
type MatchRecord = {
  id: string;
  playerXId: string;
  playerOId: string;
  board: Mark[];
  currentTurnId: string;
  winnerId: string | null;
  status: "active" | "finished";
  updatedAt: string;
};
type MatchPayload = { match: MatchRecord; players: { x: MatchPerson | null; o: MatchPerson | null } };
type ActiveMatch = { id: string; playerXId: string; playerOId: string; currentTurnId: string };
type Toast = { message: string; tone: "success" | "error" } | null;

type Scene = { id: SceneKey; title: string; subtitle: string; image: string; accent: string };

const scenes: Scene[] = [
  { id: "canyon", title: "Canyon trail", subtitle: "Clear skies, sharp moves", image: "/images/canyon-trail.jpg", accent: "#7dbdc0" },
  { id: "dunes", title: "Amber dunes", subtitle: "Golden-hour showdown", image: "/images/amber-dunes.jpg", accent: "#e6a05e" },
  { id: "cosmos", title: "Pixel cosmos", subtitle: "A little out of orbit", image: "/images/pixel-cosmos.jpg", accent: "#bd80d9" },
];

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

const demoPlayers: Player[] = [
  { id: "demo-1", username: "mira_moves", displayName: "Mira Sol", avatarUrl: null, wins: 18, lastSeenAt: new Date().toISOString(), online: true, relationship: "none", friendshipId: null },
  { id: "demo-2", username: "kai_cactus", displayName: "Kai Rowan", avatarUrl: null, wins: 12, lastSeenAt: new Date().toISOString(), online: true, relationship: "none", friendshipId: null },
  { id: "demo-3", username: "nova.north", displayName: "Nova North", avatarUrl: null, wins: 9, lastSeenAt: new Date().toISOString(), online: false, relationship: "none", friendshipId: null },
];

function getOutcome(board: Mark[]): Mark | "draw" {
  for (const [a, b, c] of winningLines) {
    if (board[a] && board[a] === board[b] && board[b] === board[c]) return board[a];
  }
  return board.every(Boolean) ? "draw" : null;
}

function chooseBotMove(board: Mark[]) {
  const winningMove = (mark: Mark) => {
    for (let index = 0; index < board.length; index += 1) {
      if (board[index] !== null) continue;
      const attempt = [...board];
      attempt[index] = mark;
      if (getOutcome(attempt) === mark) return index;
    }
    return -1;
  };

  const winning = winningMove("O");
  if (winning >= 0) return winning;
  const blocking = winningMove("X");
  if (blocking >= 0) return blocking;
  if (board[4] === null) return 4;
  const corners = [0, 2, 6, 8].filter((index) => board[index] === null);
  if (corners.length) return corners[Math.floor(Math.random() * corners.length)];
  return board.findIndex((cell) => cell === null);
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : parts[0]?.slice(0, 2) ?? "DD").toUpperCase();
}

function Avatar({ name, src, size = "md", tone = "sand" }: { name: string; src?: string | null; size?: "sm" | "md" | "lg" | "xl"; tone?: string }) {
  return (
    <span className={`avatar avatar-${size} avatar-tone-${tone}`} aria-label={name}>
      {src ? <Image src={src} alt={name} width={64} height={64} unoptimized /> : <span>{initials(name)}</span>}
    </span>
  );
}

function NavButton({
  active,
  icon,
  label,
  badge,
  onClick,
}: {
  active: boolean;
  icon: ReactNode;
  label: string;
  badge?: string;
  onClick: () => void;
}) {
  return (
    <button className={`nav-item ${active ? "nav-item-active" : ""}`} onClick={onClick}>
      <span className="nav-item-icon">{icon}</span>
      <span>{label}</span>
      {badge ? <span className="nav-badge">{badge}</span> : null}
      {active ? <span className="nav-active-indicator" /> : null}
    </button>
  );
}

function PlayerActions({
  player,
  onFriend,
  onChallenge,
  compact = false,
}: {
  player: Player;
  onFriend: (player: Player) => void;
  onChallenge: (player: Player) => void;
  compact?: boolean;
}) {
  const friendLabel = player.relationship === "friend" ? "Friends" : player.relationship === "sent" ? "Sent" : player.relationship === "received" ? "Accept" : "Add friend";
  return (
    <div className={`player-actions ${compact ? "player-actions-compact" : ""}`}>
      <button
        className={`friend-action ${player.relationship === "friend" ? "is-friend" : ""} ${player.relationship === "sent" ? "is-pending" : ""}`}
        onClick={() => onFriend(player)}
        disabled={player.relationship === "friend" || player.relationship === "sent"}
        aria-label={friendLabel}
        title={friendLabel}
      >
        {player.relationship === "friend" ? <Check size={15} /> : player.relationship === "received" ? <CheckCheck size={15} /> : <UserPlus size={15} />}
        {!compact ? <span>{friendLabel}</span> : null}
      </button>
      <button className="challenge-action" onClick={() => onChallenge(player)} aria-label={`Challenge ${player.displayName}`} title="Challenge to a game">
        <Swords size={15} />
        {!compact ? <span>Challenge</span> : null}
      </button>
    </div>
  );
}

function PlayerCard({ player, onFriend, onChallenge }: { player: Player; onFriend: (player: Player) => void; onChallenge: (player: Player) => void }) {
  return (
    <article className="player-card">
      <div className="player-card-top">
        <div className="player-card-avatar-wrap">
          <Avatar name={player.displayName} src={player.avatarUrl} size="lg" />
          <span className={`online-dot ${player.online ? "online-dot-on" : ""}`} />
        </div>
        <button className="quiet-icon-button" aria-label="More player options"><MoreHorizontal size={19} /></button>
      </div>
      <div className="player-card-person">
        <h3>{player.displayName}</h3>
        <p>@{player.username}</p>
      </div>
      <div className="player-card-meta">
        <span className={`presence-label ${player.online ? "presence-online" : ""}`}>
          <span className="status-dot" />{player.online ? "Around now" : "Away exploring"}
        </span>
        <span className="mini-win"><Trophy size={13} /> {player.wins} wins</span>
      </div>
      <PlayerActions player={player} onFriend={onFriend} onChallenge={onChallenge} />
    </article>
  );
}

function AuthDialog({
  open,
  mode,
  setMode,
  onClose,
  onSuccess,
  showToast,
}: {
  open: boolean;
  mode: AuthMode;
  setMode: (mode: AuthMode) => void;
  onClose: () => void;
  onSuccess: (user: UserRecord) => void;
  showToast: (message: string, tone?: "success" | "error") => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  if (!open) return null;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: mode === "register" ? "register" : "login", email, password, username, displayName }),
      });
      const data = (await response.json()) as { user?: UserRecord; error?: string };
      if (!response.ok || !data.user) throw new Error(data.error ?? "Something went wrong. Please try again.");
      onSuccess(data.user);
      showToast(mode === "register" ? "Your trail starts here — welcome to Dune Duel!" : "Welcome back to the dunes.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="modal-close" onClick={onClose} aria-label="Close sign in"><X size={19} /></button>
        <div className="auth-art" style={{ backgroundImage: "linear-gradient(180deg, rgba(18,30,35,.08), rgba(18,30,35,.88)), url('/images/canyon-trail.jpg')" }}>
          <div className="auth-art-brand"><span className="brand-mark brand-mark-small"><Sparkles size={16} /></span><span>DUNE <b>DUEL</b></span></div>
          <div className="auth-art-copy"><span className="eyebrow eyebrow-light">YOUR NEXT MOVE AWAITS</span><h2>Good games.<br /><em>Great rivals.</em></h2><p>Find your people, make your mark, and keep the rematch close.</p></div>
          <div className="auth-art-foot"><span><span className="status-dot status-dot-light" />A little friendly competition</span><span>EST. SEASON 04</span></div>
        </div>
        <div className="auth-form-side">
          <div className="auth-form-heading">
            <span className="auth-kicker">{mode === "register" ? "JOIN THE CLUB" : "WELCOME BACK"}</span>
            <h2 id="auth-title">{mode === "register" ? "Create your account" : "Sign in to your account"}</h2>
            <p>{mode === "register" ? "Save your stats, meet players, and start a rivalry." : "Your next match is just around the corner."}</p>
          </div>
          <form className="auth-form" onSubmit={submit}>
            {mode === "register" ? (
              <>
                <label className="field-label" htmlFor="auth-display-name">Display name</label>
                <input id="auth-display-name" className="form-input" value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="e.g. Sam Rivera" maxLength={60} />
                <label className="field-label" htmlFor="auth-username">Player username</label>
                <div className="input-with-prefix"><span>@</span><input id="auth-username" className="form-input" value={username} onChange={(event) => setUsername(event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} placeholder="yourhandle" minLength={3} maxLength={20} required /></div>
              </>
            ) : null}
            <label className="field-label" htmlFor="auth-email">Email address</label>
            <div className="input-with-icon"><Mail size={17} /><input id="auth-email" className="form-input" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required /></div>
            <div className="field-label-row"><label className="field-label" htmlFor="auth-password">Password</label>{mode === "login" ? <span className="muted-tiny">At least 8 characters</span> : null}</div>
            <div className="input-with-icon input-password"><LockKeyhole size={17} /><input id="auth-password" className="form-input" type={showPassword ? "text" : "password"} autoComplete={mode === "register" ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" minLength={8} required /><button type="button" className="password-toggle" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>
            {error ? <div className="form-error" role="alert">{error}</div> : null}
            <button className="primary-button auth-submit" type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="spin" size={17} /> : mode === "register" ? <Sparkles size={16} /> : <LogIn size={16} />}
              {submitting ? "One moment…" : mode === "register" ? "Create my account" : "Sign in"}<ArrowRight size={16} />
            </button>
          </form>
          <p className="auth-switch">{mode === "register" ? "Already a member?" : "New to the dunes?"}<button onClick={() => { setError(""); setPassword(""); setMode(mode === "register" ? "login" : "register"); }}>{mode === "register" ? "Sign in" : "Create an account"}</button></p>
          <div className="auth-safe-note"><ShieldCheck size={15} /><span>Your password is securely encrypted. We never share your email.</span></div>
        </div>
      </section>
    </div>
  );
}

function GamePanel({
  user,
  mode,
  setMode,
  localBoard,
  localTurn,
  localOutcome,
  thinking,
  onlineMatch,
  activeMatchId,
  selectedScene,
  setSelectedScene,
  isSearching,
  onCell,
  onReset,
  onQuickMatch,
  onRematch,
}: {
  user: UserRecord | null;
  mode: "solo" | "local" | "online";
  setMode: (mode: "solo" | "local" | "online") => void;
  localBoard: Mark[];
  localTurn: "X" | "O";
  localOutcome: Mark | "draw" | null;
  thinking: boolean;
  onlineMatch: MatchPayload | null;
  activeMatchId: string | null;
  selectedScene: SceneKey;
  setSelectedScene: (scene: SceneKey) => void;
  isSearching: boolean;
  onCell: (index: number) => void;
  onReset: () => void;
  onQuickMatch: () => void;
  onRematch: () => void;
}) {
  const chosenScene = scenes.find((scene) => scene.id === selectedScene) ?? scenes[0];
  const onlineGame = mode === "online" ? onlineMatch : null;
  const board = onlineGame?.match.board ?? localBoard;
  const outcome = onlineGame?.match.status === "finished"
    ? onlineGame.match.winnerId
      ? onlineGame.match.winnerId === user?.id ? "you" : "opponent"
      : "draw"
    : mode === "online" ? null : localOutcome;
  const hasOnlineMatch = Boolean(activeMatchId && onlineGame);
  const yourTurn = mode === "online"
    ? Boolean(user && onlineGame?.match.currentTurnId === user.id && onlineGame.match.status === "active")
    : mode === "solo"
      ? localTurn === "X" && !localOutcome && !thinking
      : !localOutcome;
  const boardDisabled = mode === "online"
    ? !hasOnlineMatch || !yourTurn || onlineGame?.match.status !== "active"
    : Boolean(localOutcome) || thinking || (mode === "solo" && localTurn !== "X");

  let turnTitle = "Your turn, explorer";
  let turnHint = "Pick a square and make it count.";
  if (mode === "online" && !hasOnlineMatch) {
    turnTitle = "The board is yours";
    turnHint = "Find an online player to start a live match.";
  } else if (mode === "online" && outcome === "you") {
    turnTitle = "You take the round!";
    turnHint = "A lovely little victory. Send a rematch invite.";
  } else if (mode === "online" && outcome === "opponent") {
    turnTitle = "Your rival got this one";
    turnHint = "Every great rivalry has a comeback.";
  } else if (mode === "online" && outcome === "draw") {
    turnTitle = "It's a draw";
    turnHint = "Perfectly matched. Time for another round.";
  } else if (mode === "online" && !yourTurn) {
    turnTitle = "Rival's move";
    turnHint = `${onlineGame?.players.x?.id === onlineGame?.match.currentTurnId ? onlineGame?.players.x?.displayName : onlineGame?.players.o?.displayName ?? "Your rival"} is thinking…`;
  } else if (mode === "online" && hasOnlineMatch) {
    turnTitle = "Your move, explorer";
    turnHint = "The live board syncs as you play.";
  } else if (mode === "solo" && thinking) {
    turnTitle = "Dune Bot is thinking…";
    turnHint = "A clever opponent never rushes.";
  } else if (mode === "solo" && localOutcome === "X") {
    turnTitle = "You won the round!";
    turnHint = "Your strategy is looking sharp.";
  } else if (mode === "solo" && localOutcome === "O") {
    turnTitle = "Dune Bot takes this one";
    turnHint = "Fancy a rematch? The board is ready.";
  } else if (mode !== "online" && localOutcome === "draw") {
    turnTitle = "A perfect draw";
    turnHint = "No one gives an inch. Play again?";
  } else if (mode === "local" && localTurn === "O") {
    turnTitle = "Player O's turn";
    turnHint = "Pass the device to the other explorer.";
  }

  return (
    <section className="panel arena-panel" id="game-arena">
      <div className="panel-heading arena-heading">
        <div>
          <span className="eyebrow">THE CLASSIC, REIMAGINED</span>
          <h2>Three in a row.</h2>
          <p>Simple rules. Surprisingly dramatic endings.</p>
        </div>
        <div className="mode-switch" role="tablist" aria-label="Game mode">
          <button role="tab" aria-selected={mode === "solo"} className={mode === "solo" ? "mode-active" : ""} onClick={() => setMode("solo")}><Zap size={14} /> Solo</button>
          <button role="tab" aria-selected={mode === "local"} className={mode === "local" ? "mode-active" : ""} onClick={() => setMode("local")}><Users size={14} /> 2 players</button>
          <button role="tab" aria-selected={mode === "online"} className={mode === "online" ? "mode-active" : ""} onClick={() => setMode("online")}><Globe2 size={14} /> Online</button>
        </div>
      </div>

      <div className="arena-layout">
        <div className="board-stage" style={{ backgroundImage: `linear-gradient(180deg, rgba(20,33,33,.46), rgba(20,33,33,.76)), url('${chosenScene.image}')` }}>
          <div className="board-topline">
            <div className="board-player">
              <Avatar name={mode === "online" ? onlineGame?.players.x?.displayName ?? "You" : user?.displayName ?? "You"} src={mode === "online" ? onlineGame?.players.x?.avatarUrl : user?.avatarUrl} size="sm" tone="light" />
              <div><strong>{mode === "online" ? onlineGame?.players.x?.displayName ?? "You" : user?.displayName ?? "You"}</strong><span>PLAYER X</span></div>
            </div>
            <span className="versus-pill">VS</span>
            <div className="board-player board-player-right">
              <div><strong>{mode === "online" ? onlineGame?.players.o?.displayName ?? "Waiting…" : mode === "solo" ? "Dune Bot" : "Player O"}</strong><span>{mode === "online" ? "PLAYER O" : mode === "solo" ? "LEVEL 04 · CLEVER" : "PASS & PLAY"}</span></div>
              <Avatar name={mode === "online" ? onlineGame?.players.o?.displayName ?? "Waiting" : mode === "solo" ? "Dune Bot" : "Player O"} src={mode === "online" ? onlineGame?.players.o?.avatarUrl : null} size="sm" tone="coral" />
            </div>
          </div>

          <div className="turn-status" aria-live="polite">
            <span className="turn-status-dot" />
            <span><strong>{turnTitle}</strong><small>{turnHint}</small></span>
            {mode === "online" && hasOnlineMatch ? <span className="live-pill"><span /> LIVE</span> : null}
          </div>

          <div className="game-board" role="grid" aria-label="Tic-Tac-Toe board">
            {board.map((cell, index) => (
              <button
                key={index}
                className={`game-cell ${cell ? `game-cell-${cell.toLowerCase()}` : ""} ${boardDisabled ? "game-cell-disabled" : ""}`}
                role="gridcell"
                aria-label={cell ? `Square ${index + 1}: ${cell}` : `Square ${index + 1}, empty`}
                onClick={() => onCell(index)}
                disabled={boardDisabled || Boolean(cell)}
              >
                {cell ? <span className={`game-mark mark-${cell.toLowerCase()}`}>{cell === "X" ? "×" : "○"}</span> : <span className="cell-whisper">{index + 1}</span>}
              </button>
            ))}
          </div>

          <div className="board-bottomline">
            <span><ShieldCheck size={14} /> Friendly play only</span>
            {mode === "online" && !hasOnlineMatch ? (
              <button className="find-match-button" onClick={onQuickMatch} disabled={isSearching}>{isSearching ? <Loader2 className="spin" size={14} /> : <Search size={14} />}{isSearching ? "Looking for players…" : "Find an opponent"}</button>
            ) : mode === "online" && onlineGame?.match.status === "finished" ? (
              <button className="reset-button" onClick={onRematch}><RefreshCw size={14} /> Play a rematch</button>
            ) : (
              <button className="reset-button" onClick={onReset} disabled={mode === "online" && hasOnlineMatch}><RefreshCw size={14} /> New round</button>
            )}
          </div>
        </div>

        <aside className="arena-side-panel">
          <div className="round-card">
            <div className="round-card-icon"><Sparkles size={17} /></div>
            <span className="eyebrow">A LITTLE TIP</span>
            <p>{mode === "solo" ? "Own the centre early. It's the square that sees everything." : mode === "local" ? "Keep your plans secret. The best move is often the quiet one." : "Friends play closer matches. Invite someone you know to the board."}</p>
            <span className="tip-number">TIP 0{mode === "solo" ? "4" : mode === "local" ? "2" : "7"} <span>OF 12</span></span>
          </div>
          <div className="scene-picker">
            <div className="scene-picker-heading"><div><span className="eyebrow">SET THE SCENE</span><h3>Choose a backdrop</h3></div><button className="quiet-icon-button" aria-label="Scene options"><MoreHorizontal size={18} /></button></div>
            <div className="scene-options">
              {scenes.map((scene) => (
                <button key={scene.id} className={`scene-option ${selectedScene === scene.id ? "scene-option-selected" : ""}`} onClick={() => setSelectedScene(scene.id)} aria-label={`Use ${scene.title} background`} aria-pressed={selectedScene === scene.id}>
                  <span className="scene-thumb" style={{ backgroundImage: `linear-gradient(180deg, transparent 35%, rgba(20,25,24,.42)), url('${scene.image}')` }}><span className="scene-check"><Check size={12} /></span></span>
                  <span className="scene-option-title">{scene.title}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="quick-stats-line"><span><Star size={14} /> {user ? `${user.wins} career wins` : "New season, new you"}</span><button onClick={onReset}>Reset board <ChevronRight size={14} /></button></div>
        </aside>
      </div>
    </section>
  );
}

function AuthRequiredCard({ onSignIn, onCreate }: { onSignIn: () => void; onCreate: () => void }) {
  return (
    <div className="auth-required-card">
      <div className="auth-required-icon"><Users size={24} /></div>
      <span className="eyebrow">THE GOOD PART IS BETTER TOGETHER</span>
      <h2>Find your people.</h2>
      <p>Create a free account to add friends, challenge players, save your stats, and keep your games in sync.</p>
      <div className="auth-required-actions"><button className="primary-button" onClick={onCreate}><Sparkles size={16} /> Create free account <ArrowRight size={16} /></button><button className="text-button" onClick={onSignIn}>I already have an account</button></div>
      <div className="auth-required-perks"><span><Check size={14} /> Free to play</span><span><Check size={14} /> Your photos stay yours</span><span><Check size={14} /> No downloads</span></div>
    </div>
  );
}

export function Dashboard() {
  const [user, setUser] = useState<UserRecord | null>(null);
  const [activeNav, setActiveNav] = useState<NavKey>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>("register");
  const [searchQuery, setSearchQuery] = useState("");
  const [players, setPlayers] = useState<Player[]>([]);
  const [friends, setFriends] = useState<Player[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<Invite[]>([]);
  const [outgoingInvites, setOutgoingInvites] = useState<Invite[]>([]);
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [onlineMatch, setOnlineMatch] = useState<MatchPayload | null>(null);
  const [mode, setMode] = useState<"solo" | "local" | "online">("solo");
  const [localBoard, setLocalBoard] = useState<Mark[]>(Array(9).fill(null));
  const [localTurn, setLocalTurn] = useState<"X" | "O">("X");
  const [localOutcome, setLocalOutcome] = useState<Mark | "draw" | null>(null);
  const [thinking, setThinking] = useState(false);
  const [selectedScene, setSelectedScene] = useState<SceneKey>("canyon");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileDraft, setProfileDraft] = useState({ username: "", displayName: "", avatarUrl: "" as string | null });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [toast, setToast] = useState<Toast>(null);
  const [socialRefreshKey, setSocialRefreshKey] = useState(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playerInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((message: string, tone: "success" | "error" = "success") => {
    setToast({ message, tone });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4200);
  }, []);

  useEffect(() => {
    let current = true;
    fetch("/api/auth", { cache: "no-store" })
      .then((response) => response.json())
      .then((data: { user?: UserRecord | null }) => {
        if (current && data.user) {
          setUser(data.user);
          setProfileDraft({ username: data.user.username, displayName: data.user.displayName, avatarUrl: data.user.avatarUrl });
        }
      })
      .catch(() => undefined)
      .finally(() => undefined);
    return () => { current = false; };
  }, []);

  useEffect(() => {
    if (!user) return;

    let disposed = false;
    const loadSocial = async () => {
      try {
        const query = searchQuery.trim();
        const [socialResponse, inviteResponse] = await Promise.all([
          fetch(`/api/players${query ? `?q=${encodeURIComponent(query)}` : ""}`, { cache: "no-store" }),
          fetch("/api/invites", { cache: "no-store" }),
        ]);
        if (!socialResponse.ok || !inviteResponse.ok) return;
        const socialData = await socialResponse.json() as { players: Player[]; friends: Player[]; incomingRequests: FriendRequest[] };
        const inviteData = await inviteResponse.json() as { incoming: Invite[]; outgoing: Invite[]; activeMatches: ActiveMatch[] };
        if (disposed) return;
        setPlayers(socialData.players ?? []);
        setFriends(socialData.friends ?? []);
        setFriendRequests(socialData.incomingRequests ?? []);
        setIncomingInvites(inviteData.incoming ?? []);
        setOutgoingInvites(inviteData.outgoing ?? []);
        const liveMatches = inviteData.activeMatches ?? [];
        const acceptedMatch = liveMatches.find((match) => match.id === activeMatchId) ?? liveMatches[0];
        if (acceptedMatch && acceptedMatch.id !== activeMatchId) {
          setActiveMatchId(acceptedMatch.id);
          setMode("online");
          setActiveNav("arena");
          showToast("Your rival accepted — the live board is ready.");
        }
      } catch {
        // A brief connection hiccup should not interrupt a game already in progress.
      }
    };

    const initialDelay = window.setTimeout(() => void loadSocial(), 160);
    const interval = window.setInterval(() => void loadSocial(), 8500);
    return () => {
      disposed = true;
      window.clearTimeout(initialDelay);
      window.clearInterval(interval);
    };
  }, [user, searchQuery, socialRefreshKey, activeMatchId, showToast]);

  useEffect(() => {
    if (!user || !activeMatchId) return;
    let disposed = false;
    const loadMatch = async () => {
      try {
        const response = await fetch(`/api/matches/${activeMatchId}`, { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json() as MatchPayload;
        if (!disposed) setOnlineMatch(data);
      } catch {
        // Keep the last known board visible until the connection returns.
      }
    };
    void loadMatch();
    const interval = window.setInterval(() => void loadMatch(), 2100);
    return () => {
      disposed = true;
      window.clearInterval(interval);
    };
  }, [user, activeMatchId]);

  const notificationCount = friendRequests.length + incomingInvites.length;
  const featuredPlayers = user ? players.slice(0, 3) : demoPlayers;
  const winRate = user && user.wins + user.losses + user.draws > 0
    ? Math.round((user.wins / (user.wins + user.losses + user.draws)) * 100)
    : user ? 0 : 68;

  const signIn = (nextMode: AuthMode = "login") => {
    setAuthMode(nextMode);
    setAuthOpen(true);
  };

  const handleAuthSuccess = (nextUser: UserRecord) => {
    setUser(nextUser);
    setProfileDraft({ username: nextUser.username, displayName: nextUser.displayName, avatarUrl: nextUser.avatarUrl });
    setAuthOpen(false);
    setActiveNav("overview");
    setSocialRefreshKey((value) => value + 1);
  };

  const requireAccount = (nextMode: AuthMode = "register") => {
    signIn(nextMode);
    showToast("Create a free account to keep this adventure going.");
  };

  const setPage = (page: NavKey) => {
    setActiveNav(page);
    setMobileMenuOpen(false);
    setNotificationsOpen(false);
  };

  const setGameMode = (nextMode: "solo" | "local" | "online") => {
    setMode(nextMode);
    if (nextMode === "online") {
      if (!user) return requireAccount();
      setActiveNav("arena");
    }
  };

  const resetLocalBoard = () => {
    setLocalBoard(Array(9).fill(null));
    setLocalTurn("X");
    setLocalOutcome(null);
    setThinking(false);
  };

  const playCell = async (index: number) => {
    if (mode === "online") {
      if (!user || !activeMatchId || !onlineMatch || onlineMatch.match.currentTurnId !== user.id || onlineMatch.match.board[index] !== null || onlineMatch.match.status !== "active") return;
      try {
        const response = await fetch(`/api/matches/${activeMatchId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "move", cell: index }),
        });
        const data = await response.json() as { match?: MatchRecord; error?: string };
        if (!response.ok || !data.match) throw new Error(data.error ?? "That move could not be played.");
        setOnlineMatch((current) => current ? { ...current, match: data.match! } : current);
        if (data.match.status === "finished") {
          setSocialRefreshKey((value) => value + 1);
          setUser((current) => current ? {
            ...current,
            wins: data.match!.winnerId === current.id ? current.wins + 1 : current.wins,
            losses: data.match!.winnerId && data.match!.winnerId !== current.id ? current.losses + 1 : current.losses,
            draws: !data.match!.winnerId ? current.draws + 1 : current.draws,
          } : current);
        }
      } catch (error) {
        showToast(error instanceof Error ? error.message : "That move could not be played.", "error");
      }
      return;
    }

    if (localBoard[index] !== null || localOutcome || thinking || (mode === "solo" && localTurn !== "X")) return;
    const nextBoard = [...localBoard];
    nextBoard[index] = localTurn;
    const result = getOutcome(nextBoard);
    setLocalBoard(nextBoard);
    if (result) {
      setLocalOutcome(result);
      return;
    }

    if (mode === "solo") {
      setLocalTurn("O");
      setThinking(true);
      window.setTimeout(() => {
        const botBoard = [...nextBoard];
        const botIndex = chooseBotMove(botBoard);
        if (botIndex >= 0) botBoard[botIndex] = "O";
        const botResult = getOutcome(botBoard);
        setLocalBoard(botBoard);
        setLocalTurn("X");
        setLocalOutcome(botResult);
        setThinking(false);
      }, 520);
    } else {
      setLocalTurn(localTurn === "X" ? "O" : "X");
    }
  };

  const handleFriendAction = async (player: Player) => {
    if (!user || player.id.startsWith("demo-")) return requireAccount();
    const action = player.relationship === "received" ? "accept" : "request";
    try {
      const response = await fetch("/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "accept" ? { action, friendshipId: player.friendshipId } : { action, targetId: player.id }),
      });
      const data = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(data.error ?? "That friend action could not be completed.");
      showToast(data.message ?? (action === "accept" ? `You and ${player.displayName} are friends now.` : `Friend request sent to ${player.displayName}.`));
      setSocialRefreshKey((value) => value + 1);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "That friend action could not be completed.", "error");
    }
  };

  const handleFriendResponse = async (friendshipId: string, action: "accept" | "decline", name: string) => {
    if (!user) return requireAccount();
    try {
      const response = await fetch("/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, friendshipId }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not update this request.");
      showToast(action === "accept" ? `${name} is in your circle now.` : "Friend request declined.");
      setSocialRefreshKey((value) => value + 1);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not update this request.", "error");
    }
  };

  const handleChallenge = async (player: Player) => {
    if (!user || player.id.startsWith("demo-")) return requireAccount();
    try {
      const response = await fetch("/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "challenge", targetId: player.id }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Challenge could not be sent.");
      showToast(`Challenge sent to ${player.displayName}. Fingers crossed!`);
      setSocialRefreshKey((value) => value + 1);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Challenge could not be sent.", "error");
    }
  };

  const quickMatch = async () => {
    if (!user) return requireAccount();
    setMode("online");
    setActiveNav("arena");
    setActiveMatchId(null);
    setOnlineMatch(null);
    setIsSearching(true);
    try {
      const response = await fetch("/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "matchmake" }),
      });
      const data = await response.json() as { error?: string; opponent?: { displayName: string } };
      if (!response.ok) throw new Error(data.error ?? "There are no players available yet.");
      showToast(`A challenge is on its way to ${data.opponent?.displayName ?? "another explorer"}.`);
      setSocialRefreshKey((value) => value + 1);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "There are no players available yet.", "error");
    } finally {
      setIsSearching(false);
    }
  };

  const startRematch = async () => {
    if (!user || !onlineMatch) return requireAccount();
    const targetId = onlineMatch.match.playerXId === user.id ? onlineMatch.match.playerOId : onlineMatch.match.playerXId;
    const rivalName = onlineMatch.players.x?.id === targetId ? onlineMatch.players.x.displayName : onlineMatch.players.o?.displayName ?? "your rival";
    try {
      const response = await fetch("/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "challenge", targetId }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Rematch challenge could not be sent.");
      setActiveMatchId(null);
      setOnlineMatch(null);
      showToast(`Rematch challenge sent to ${rivalName}.`);
      setSocialRefreshKey((value) => value + 1);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Rematch challenge could not be sent.", "error");
    }
  };

  const respondToInvite = async (invite: Invite, responseValue: "accept" | "decline") => {
    if (!user) return requireAccount();
    try {
      const response = await fetch("/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "respond", inviteId: invite.id, response: responseValue }),
      });
      const data = await response.json() as { error?: string; match?: MatchRecord };
      if (!response.ok) throw new Error(data.error ?? "This challenge is no longer available.");
      if (data.match) {
        setActiveMatchId(data.match.id);
        setMode("online");
        setPage("arena");
        showToast(`${invite.player.displayName} is ready. Your match is live!`);
      } else {
        showToast(responseValue === "decline" ? "Challenge declined." : "Challenge accepted.");
      }
      setSocialRefreshKey((value) => value + 1);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "This challenge is no longer available.", "error");
    }
  };

  const handleAvatarFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setProfileError("Choose an image file to use as your avatar.");
      return;
    }
    if (file.size > 1_500_000) {
      setProfileError("Choose a photo under 1.5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setProfileDraft((draft) => ({ ...draft, avatarUrl: reader.result as string }));
        setProfileError("");
      }
    };
    reader.readAsDataURL(file);
  };

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return requireAccount();
    setProfileSaving(true);
    setProfileError("");
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profileDraft),
      });
      const data = await response.json() as { error?: string; user?: UserRecord };
      if (!response.ok || !data.user) throw new Error(data.error ?? "Your profile could not be saved.");
      setUser(data.user);
      setProfileDraft({ username: data.user.username, displayName: data.user.displayName, avatarUrl: data.user.avatarUrl });
      showToast("Profile saved. Looking good, explorer!");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Your profile could not be saved.";
      setProfileError(message);
      showToast(message, "error");
    } finally {
      setProfileSaving(false);
    }
  };

  const logout = async () => {
    try { await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "logout" }) }); } catch { /* local sign-out still works */ }
    setUser(null);
    setActiveNav("overview");
    setMode("solo");
    setActiveMatchId(null);
    setOnlineMatch(null);
    setPlayers([]);
    setFriends([]);
    setFriendRequests([]);
    setIncomingInvites([]);
    setOutgoingInvites([]);
    showToast("You have signed out. See you on the trail!");
  };

  const focusSearch = () => {
    setPage("players");
    window.setTimeout(() => playerInputRef.current?.focus(), 30);
  };

  const pageTitle: Record<NavKey, { eyebrow: string; title: string; description: string }> = {
    overview: { eyebrow: "YOUR LITTLE CORNER OF THE DESERT", title: `Welcome${user ? ` back, ${user.displayName.split(" ")[0]}` : ", explorer"}.`, description: "A little strategy, a little sunshine, and a place to find your next rival." },
    arena: { eyebrow: "THE BOARD IS SET", title: "Make your next move.", description: "Play a thoughtful solo round, challenge a friend, or find someone online." },
    players: { eyebrow: "THE COMMUNITY", title: "Meet your next rival.", description: "Find a familiar face, make a new friend, and invite them to the board." },
    friends: { eyebrow: "YOUR INNER CIRCLE", title: "Good company, great games.", description: "Keep up with your friends and see who is ready for a rematch." },
    profile: { eyebrow: "YOUR PLAYER CARD", title: "Make it yours.", description: "A little photo, a name, a few hard-earned wins. That's your story." },
  };
  const heading = pageTitle[activeNav];

  return (
    <div className="app-shell">
      {mobileMenuOpen ? <button className="mobile-scrim" aria-label="Close menu" onClick={() => setMobileMenuOpen(false)} /> : null}
      <aside className={`sidebar ${mobileMenuOpen ? "sidebar-mobile-open" : ""}`}>
        <div className="sidebar-brand-row">
          <button className="brand-lockup" onClick={() => setPage("overview")} aria-label="Dune Duel home">
            <span className="brand-mark"><Sparkles size={18} strokeWidth={2.2} /></span>
            <span className="brand-words">DUNE <b>DUEL</b><small>PLAY CLUB</small></span>
          </button>
          <button className="sidebar-close mobile-only" onClick={() => setMobileMenuOpen(false)} aria-label="Close navigation"><X size={18} /></button>
        </div>

        <div className="sidebar-overline">YOUR PLAYGROUND</div>
        <nav className="main-nav" aria-label="Main navigation">
          <NavButton active={activeNav === "overview"} icon={<Compass size={18} />} label="Overview" onClick={() => setPage("overview")} />
          <NavButton active={activeNav === "arena"} icon={<Gamepad2 size={18} />} label="Game arena" onClick={() => setPage("arena")} />
          <NavButton active={activeNav === "players"} icon={<Search size={18} />} label="Find players" onClick={() => setPage("players")} />
          <NavButton active={activeNav === "friends"} icon={<Users size={18} />} label="My friends" badge={user && friends.length ? String(friends.length) : undefined} onClick={() => setPage("friends")} />
        </nav>

        <div className="sidebar-overline sidebar-overline-spaced">YOUR ACCOUNT</div>
        <nav className="main-nav" aria-label="Account navigation">
          <NavButton active={activeNav === "profile"} icon={<UserRound size={18} />} label="Player profile" onClick={() => user ? setPage("profile") : requireAccount()} />
          <button className="nav-item" onClick={() => showToast("You're all set — friendly games only, always.")}><span className="nav-item-icon"><ShieldCheck size={18} /></span><span>Safe play</span></button>
        </nav>

        <div className="sidebar-spacer" />
        <div className="season-card" style={{ backgroundImage: "linear-gradient(155deg, rgba(26,38,37,.5), rgba(20,30,30,.93)), url('/images/pixel-cosmos.jpg')" }}>
          <div className="season-card-top"><span className="season-chip"><span /> SEASON 04</span><Sparkles size={15} /></div>
          <p>Make your<br /><em>mark in the sand.</em></p>
          <div className="season-progress-row"><span>Season journey</span><span>03 / 08</span></div>
          <div className="progress-track"><span style={{ width: "38%" }} /></div>
        </div>

        <div className="sidebar-bottom">
          {user ? (
            <button className="sidebar-user" onClick={() => setPage("profile")}>
              <Avatar name={user.displayName} src={user.avatarUrl} size="md" tone="coral" />
              <span className="sidebar-user-copy"><strong>{user.displayName}</strong><small>@{user.username}</small></span>
              <ChevronDown size={16} />
            </button>
          ) : (
            <button className="sidebar-guest" onClick={() => signIn("register")}><span className="guest-avatar"><UserRound size={18} /></span><span><strong>Guest explorer</strong><small>Save your progress</small></span><ArrowRight size={15} /></button>
          )}
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu-button mobile-only" onClick={() => setMobileMenuOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
            <div className="breadcrumbs"><span>PLAY CLUB</span><ChevronRight size={13} /><strong>{activeNav === "overview" ? "OVERVIEW" : activeNav.toUpperCase()}</strong></div>
          </div>
          <div className="topbar-right">
            <button className="top-search" onClick={focusSearch} aria-label="Search for players"><Search size={16} /><span>Search players...</span><kbd>/</kbd></button>
            <span className="topbar-divider" />
            <button className={`notification-button ${notificationsOpen ? "notification-open" : ""}`} onClick={() => { if (!user) return requireAccount(); setNotificationsOpen((open) => !open); }} aria-label={`${notificationCount} notifications`}>
              <Bell size={18} />{notificationCount > 0 ? <span className="notification-dot">{notificationCount > 9 ? "9+" : notificationCount}</span> : null}
            </button>
            {user ? (
              <button className="top-profile-button" onClick={() => setPage("profile")}><Avatar name={user.displayName} src={user.avatarUrl} size="sm" tone="coral" /><span>{user.displayName.split(" ")[0]}</span><ChevronDown size={14} /></button>
            ) : (
              <button className="top-signin-button" onClick={() => signIn("login")}><LogIn size={15} /> Sign in</button>
            )}
          </div>
          {notificationsOpen ? (
            <div className="notification-popover">
              <div className="notification-popover-head"><div><span className="eyebrow">THE GOOD STUFF</span><h3>Notifications</h3></div><button className="quiet-icon-button" onClick={() => setNotificationsOpen(false)} aria-label="Close notifications"><X size={17} /></button></div>
              {!friendRequests.length && !incomingInvites.length ? <div className="empty-notifications"><span><Sparkles size={19} /></span><strong>All caught up</strong><p>When a friend or challenge arrives, it will show up here.</p></div> : null}
              {incomingInvites.map((invite) => (
                <div className="notification-item" key={invite.id}><Avatar name={invite.player.displayName} src={invite.player.avatarUrl} size="sm" /><div className="notification-copy"><strong>{invite.player.displayName}</strong><span>challenged you to a game</span></div><button className="notification-accept" onClick={() => void respondToInvite(invite, "accept")} aria-label="Accept challenge"><Check size={15} /></button><button className="notification-dismiss" onClick={() => void respondToInvite(invite, "decline")} aria-label="Decline challenge"><X size={14} /></button></div>
              ))}
              {friendRequests.map((request) => (
                <div className="notification-item" key={request.friendshipId}><Avatar name={request.displayName} src={request.avatarUrl} size="sm" /><div className="notification-copy"><strong>{request.displayName}</strong><span>wants to be your friend</span></div><button className="notification-accept" onClick={() => void handleFriendResponse(request.friendshipId, "accept", request.displayName)} aria-label="Accept friend request"><Check size={15} /></button><button className="notification-dismiss" onClick={() => void handleFriendResponse(request.friendshipId, "decline", request.displayName)} aria-label="Decline friend request"><X size={14} /></button></div>
              ))}
              {outgoingInvites.length ? <div className="outgoing-note"><Clock3 size={13} /> {outgoingInvites.length} challenge{outgoingInvites.length === 1 ? "" : "s"} waiting for a reply</div> : null}
            </div>
          ) : null}
        </header>

        <main className="workspace">
          <div className="page-heading-row">
            <div className="page-heading-copy"><div className="page-eyebrow"><span className="eyebrow-sparkle"><Sparkles size={12} /></span>{heading.eyebrow}</div><h1>{heading.title}</h1><p>{heading.description}</p></div>
            <div className="page-heading-actions">
              <div className="season-pill"><span className="season-live-dot" /> THE LATE-SUMMER SEASON</div>
              {activeNav !== "profile" ? <button className="primary-button heading-play-button" onClick={() => { setPage("arena"); setMode("solo"); }}><Gamepad2 size={16} /> Play a round <ArrowRight size={15} /></button> : null}
            </div>
          </div>

          {activeNav === "overview" ? (
            <>
              <section className="feature-banner" style={{ backgroundImage: "linear-gradient(90deg, rgba(26,34,31,.9) 0%, rgba(26,34,31,.74) 42%, rgba(26,34,31,.17) 100%), url('/images/amber-dunes.jpg')" }}>
                <div className="feature-content"><span className="feature-season-tag"><Sparkles size={13} /> THE DUNE DUEL PLAY CLUB <span>·</span> SEASON 04</span><h2>A little strategy.<br />A lot of <em>bragging rights.</em></h2><p>Your next favourite game is right here. Settle in, pick a side, and see what three in a row can do.</p><div className="feature-actions"><button className="feature-cta" onClick={() => { setPage("arena"); setMode("solo"); }}><span><Gamepad2 size={17} /></span> Start a game <ArrowRight size={16} /></button><button className="feature-link" onClick={() => setPage("players")}>Meet the players <ArrowRight size={15} /></button></div></div>
                <div className="feature-stamp"><span className="stamp-sparkle"><Sparkles size={17} /></span><span>GOOD GAMES<br /><b>LIVE HERE</b></span><span className="stamp-season">EST. SEASON 04</span></div>
                <div className="feature-bottom"><span><span className="feature-online-dot" /> A warm welcome, always</span><span>PLAY AT YOUR PACE <ArrowRight size={13} /></span></div>
              </section>

              <section className="stats-row" aria-label="Player statistics">
                <div className="stat-card"><span className="stat-icon stat-icon-coral"><Trophy size={17} /></span><div className="stat-copy"><span>CAREER WINS</span><strong>{user ? user.wins : "12"}</strong></div><span className="stat-trend">{user ? "Your story" : "+3 this week"}</span></div>
                <div className="stat-card"><span className="stat-icon stat-icon-teal"><Zap size={17} /></span><div className="stat-copy"><span>WIN RATE</span><strong>{winRate}<small>%</small></strong></div><span className="stat-trend trend-positive"><span /> Looking sharp</span></div>
                <div className="stat-card"><span className="stat-icon stat-icon-lilac"><Users size={17} /></span><div className="stat-copy"><span>IN YOUR CIRCLE</span><strong>{user ? friends.length : "4"}</strong></div><span className="stat-trend">{user ? `${players.filter((player) => player.online && player.relationship === "friend").length} online now` : "Good company"}</span></div>
                <div className="stat-card stat-card-streak"><span className="stat-icon stat-icon-gold"><Star size={17} /></span><div className="stat-copy"><span>PLAYER LEVEL</span><strong>{user ? Math.max(1, Math.floor(user.wins / 4) + 1).toString().padStart(2, "0") : "08"}</strong></div><span className="stat-trend">The trailblazer</span></div>
              </section>

              <div className="dashboard-grid">
                <GamePanel user={user} mode={mode} setMode={setGameMode} localBoard={localBoard} localTurn={localTurn} localOutcome={localOutcome} thinking={thinking} onlineMatch={onlineMatch} activeMatchId={activeMatchId} selectedScene={selectedScene} setSelectedScene={setSelectedScene} isSearching={isSearching} onCell={(index) => void playCell(index)} onReset={resetLocalBoard} onQuickMatch={() => void quickMatch()} onRematch={() => void startRematch()} />
                <aside className="panel lobby-panel">
                  <div className="lobby-heading"><div><span className="eyebrow">THE COMMUNITY</span><h2>Players around</h2></div><button className="view-all-button" onClick={() => setPage("players")}>See all <ArrowRight size={14} /></button></div>
                  <p className="lobby-subtitle">A few friendly faces on the trail.</p>
                  <div className="lobby-online-count"><span className="online-ripple"><i /></span><strong>{user ? players.filter((player) => player.online).length : "18"} players around</strong><span>right now</span></div>
                  <div className="mini-player-list">
                    {featuredPlayers.length ? featuredPlayers.map((player) => (
                      <div className="mini-player" key={player.id}>
                        <div className="mini-player-person"><span className="mini-avatar-wrap"><Avatar name={player.displayName} src={player.avatarUrl} size="md" tone={player.id.endsWith("2") ? "teal" : player.id.endsWith("3") ? "lilac" : "coral"} /><span className={`online-dot ${player.online ? "online-dot-on" : ""}`} /></span><span className="mini-player-name"><strong>{player.displayName}</strong><small>@{player.username}</small></span></div>
                        <PlayerActions player={player} onFriend={handleFriendAction} onChallenge={handleChallenge} compact />
                      </div>
                    )) : <div className="empty-lobby"><span className="empty-lobby-icon"><Users size={20} /></span><strong>Your next rival is out there.</strong><p>Search the club and say hello.</p></div>}
                  </div>
                  <button className="lobby-find-button" onClick={() => user ? setPage("players") : requireAccount()}><Search size={15} /> Find your next rival <ArrowRight size={14} /></button>
                  <div className="lobby-footer"><span><ShieldCheck size={14} /> Kindness is always in season</span><button onClick={() => showToast("A friendly reminder: play fair, be kind, and enjoy the game.")}>Our promise <ChevronRight size={13} /></button></div>
                </aside>
              </div>

              <div className="bottom-note"><span className="bottom-note-icon"><Sparkles size={14} /></span><span><strong>Made for the love of the game.</strong> No pressure, no stakes. Just good people and a little friendly competition.</span><button onClick={() => showToast("Your next round is always just one click away.")}>Our story <ArrowRight size={14} /></button></div>
            </>
          ) : null}

          {activeNav === "arena" ? (
            <div className="arena-page-layout"><GamePanel user={user} mode={mode} setMode={setGameMode} localBoard={localBoard} localTurn={localTurn} localOutcome={localOutcome} thinking={thinking} onlineMatch={onlineMatch} activeMatchId={activeMatchId} selectedScene={selectedScene} setSelectedScene={setSelectedScene} isSearching={isSearching} onCell={(index) => void playCell(index)} onReset={resetLocalBoard} onQuickMatch={() => void quickMatch()} onRematch={() => void startRematch()} />
              <aside className="arena-page-aside"><div className="arena-aside-card arena-aside-banner" style={{ backgroundImage: "linear-gradient(180deg, rgba(24,32,33,.09), rgba(24,32,33,.88)), url('/images/canyon-trail.jpg')" }}><span className="eyebrow eyebrow-light">A LITTLE FRIENDLY RIVALRY</span><h3>Good luck.<br /><em>Have fun.</em></h3><p>The best round is the one you both want to play again.</p><span className="arena-aside-mark"><Swords size={21} /></span></div><div className="arena-aside-card"><div className="aside-card-heading"><span className="aside-card-icon"><Trophy size={17} /></span><span className="eyebrow">YOUR SEASON SO FAR</span></div><div className="season-record"><span>Wins</span><strong>{user?.wins ?? 12}</strong></div><div className="season-record"><span>Losses</span><strong>{user?.losses ?? 5}</strong></div><div className="season-record"><span>Draws</span><strong>{user?.draws ?? 3}</strong></div><div className="record-divider" /><p>Every round is a fresh start. Your stats are just a story, not a scorecard.</p></div><button className="aside-help-link" onClick={() => showToast("Three in a row wins. A full board with no winner is a draw. Have fun!")}><span><Sparkles size={16} /></span>How to play <ArrowRight size={15} /></button></aside>
            </div>
          ) : null}

          {activeNav === "players" ? (
            <section className="directory-section">
              {!user ? <AuthRequiredCard onSignIn={() => signIn("login")} onCreate={() => signIn("register")} /> : (
                <>
                  <div className="directory-toolbar"><div className="directory-search"><Search size={17} /><input ref={playerInputRef} value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search by name or username..." aria-label="Search players" /><kbd>⌘ K</kbd>{searchQuery ? <button onClick={() => setSearchQuery("")} aria-label="Clear search"><X size={16} /></button> : null}</div><button className="filter-button" onClick={() => showToast("Showing the newest and most active explorers first.")}><Settings2 size={15} /> Popular <ChevronDown size={14} /></button></div>
                  <div className="directory-summary"><span>{searchQuery ? <><strong>{players.length}</strong> {players.length === 1 ? "explorer" : "explorers"} found for “{searchQuery}”</> : <><strong>{players.length}</strong> explorers in the club</>}</span><span className="directory-live"><span /> Updates every few seconds</span></div>
                  {players.length ? <div className="player-directory-grid">{players.map((player) => <PlayerCard key={player.id} player={player} onFriend={handleFriendAction} onChallenge={handleChallenge} />)}</div> : <div className="directory-empty"><span className="empty-search-icon"><Search size={23} /></span><h3>{searchQuery ? "No one by that name just yet." : "Your corner of the club is quiet."}</h3><p>{searchQuery ? "Try a different spelling or search by their username." : "Check back soon — more explorers are joining the trail."}</p>{searchQuery ? <button className="text-button" onClick={() => setSearchQuery("")}>Clear your search</button> : null}</div>}
                  <div className="directory-note"><ShieldCheck size={15} /><span>Everyone here is playing for fun. Be thoughtful, be kind, and enjoy the game.</span><button onClick={() => setPage("friends")}>Your friends <ArrowRight size={14} /></button></div>
                </>
              )}
            </section>
          ) : null}

          {activeNav === "friends" ? (
            <section className="friends-section">
              {!user ? <AuthRequiredCard onSignIn={() => signIn("login")} onCreate={() => signIn("register")} /> : (
                <>
                  {friendRequests.length ? <div className="friends-requests panel"><div className="friends-section-heading"><div><span className="eyebrow">A NEW HELLO</span><h2>Friend requests <span className="request-count">{friendRequests.length}</span></h2></div><span className="request-soft-badge"><Sparkles size={13} /> Nice!</span></div><div className="request-list">{friendRequests.map((request) => <div className="request-card" key={request.friendshipId}><Avatar name={request.displayName} src={request.avatarUrl} size="lg" /><div className="request-copy"><strong>{request.displayName}</strong><span>@{request.username} wants to join your circle</span></div><button className="request-accept" onClick={() => void handleFriendResponse(request.friendshipId, "accept", request.displayName)}><Check size={15} /> Accept</button><button className="request-decline" onClick={() => void handleFriendResponse(request.friendshipId, "decline", request.displayName)} aria-label="Decline friend request"><X size={16} /></button></div>)}</div></div> : null}
                  <div className="friends-list-panel panel"><div className="friends-section-heading"><div><span className="eyebrow">YOUR INNER CIRCLE</span><h2>Friends <span className="friend-count">{friends.length}</span></h2></div><button className="outline-button" onClick={() => setPage("players")}><UserPlus size={15} /> Find friends</button></div>
                    {friends.length ? <div className="friends-grid">{friends.map((friend) => <PlayerCard key={friend.id} player={friend} onFriend={handleFriendAction} onChallenge={handleChallenge} />)}</div> : <div className="friends-empty"><span className="friends-empty-icon"><Users size={22} /></span><h3>Every good rivalry starts with hello.</h3><p>Your friends will show up here. Find someone from the club and send them a request.</p><button className="primary-button" onClick={() => setPage("players")}><Search size={15} /> Explore players <ArrowRight size={15} /></button></div>}
                  </div>
                  <div className="friendship-footnote"><span><Heart size={15} /> A good friend is always up for a rematch.</span><span>Kindness looks good on everyone.</span></div>
                </>
              )}
            </section>
          ) : null}

          {activeNav === "profile" ? (
            <section className="profile-page">
              {!user ? <AuthRequiredCard onSignIn={() => signIn("login")} onCreate={() => signIn("register")} /> : (
                <>
                  <div className="profile-layout"><div className="profile-edit-panel panel"><div className="profile-section-heading"><div><span className="eyebrow">THE EXPLORER BEHIND THE MOVES</span><h2>Player profile</h2></div><span className="profile-private-pill"><ShieldCheck size={14} /> Your space</span></div>
                    <form className="profile-form" onSubmit={(event) => void saveProfile(event)}>
                      <div className="avatar-upload-row"><div className="avatar-upload-preview"><Avatar name={profileDraft.displayName || user.displayName} src={profileDraft.avatarUrl} size="xl" tone="coral" /><label className="avatar-camera-button" htmlFor="avatar-file"><Camera size={15} /><span className="sr-only">Upload profile picture</span></label><input id="avatar-file" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleAvatarFile} hidden /></div><div className="avatar-upload-copy"><strong>Make yourself at home.</strong><span>Pick a photo your friends will recognise.</span><label className="upload-photo-button" htmlFor="avatar-file"><ImagePlus size={14} /> Upload a photo</label><small>JPG, PNG, GIF or WebP · up to 1.5 MB</small></div></div>
                      <div className="profile-form-divider" />
                      <div className="profile-field-grid"><div className="profile-field"><label className="field-label" htmlFor="profile-name">Display name</label><input id="profile-name" className="form-input" value={profileDraft.displayName} onChange={(event) => setProfileDraft((draft) => ({ ...draft, displayName: event.target.value }))} maxLength={60} required /><span>This is how your friends will know you.</span></div><div className="profile-field"><label className="field-label" htmlFor="profile-handle">Player username</label><div className="input-with-prefix"><span>@</span><input id="profile-handle" className="form-input" value={profileDraft.username} onChange={(event) => setProfileDraft((draft) => ({ ...draft, username: event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "") }))} minLength={3} maxLength={20} required /></div><span>Letters, numbers and underscores. This is how players find you.</span></div><div className="profile-field profile-email-field"><label className="field-label" htmlFor="profile-email">Email address</label><div className="input-with-icon"><Mail size={16} /><input id="profile-email" className="form-input" value={user.email} readOnly /></div><span>Your email is private and never shown to other players.</span></div></div>
                      {profileError ? <div className="form-error profile-error" role="alert">{profileError}</div> : null}
                      <div className="profile-form-footer"><button className="primary-button" type="submit" disabled={profileSaving}>{profileSaving ? <Loader2 className="spin" size={16} /> : <Check size={16} />}{profileSaving ? "Saving changes…" : "Save changes"}<ArrowRight size={15} /></button><button className="profile-logout-button" type="button" onClick={() => void logout()}><LogOut size={15} /> Sign out</button></div>
                    </form>
                  </div>
                  <aside className="profile-stats-panel"><div className="profile-cover" style={{ backgroundImage: "linear-gradient(180deg, rgba(26,34,31,.06), rgba(26,34,31,.82)), url('/images/amber-dunes.jpg')" }}><span className="cover-season">SEASON 04 · EXPLORER</span><Avatar name={profileDraft.displayName || user.displayName} src={profileDraft.avatarUrl} size="xl" tone="coral" /><strong>{profileDraft.displayName || user.displayName}</strong><span>@{profileDraft.username || user.username}</span><div className="cover-level"><Crown size={14} /> LEVEL {String(Math.max(1, Math.floor(user.wins / 4) + 1)).padStart(2, "0")}</div></div><div className="profile-stat-list"><div><span><Trophy size={15} /> Wins</span><strong>{user.wins}</strong></div><div><span><Swords size={15} /> Rounds played</span><strong>{user.wins + user.losses + user.draws}</strong></div><div><span><Users size={15} /> Friends</span><strong>{friends.length}</strong></div><div><span><Zap size={15} /> Win rate</span><strong>{winRate}%</strong></div></div><div className="profile-kindness"><span><Sparkles size={15} /></span><p>You&apos;re part of what makes this place feel like home.</p></div></aside></div>
                  <div className="account-security-note"><ShieldCheck size={16} /><span><strong>Your account, your way.</strong> Passwords are encrypted before they&apos;re saved. Your photo and email stay private.</span><button onClick={() => showToast("Need a hand? Reach us at hello@duneduel.example")}><span>Need help?</span><ArrowRight size={14} /></button></div>
                </>
              )}
            </section>
          ) : null}

          <footer className="page-footer"><span>© 2026 DUNE DUEL PLAY CLUB</span><span>Made for the love of the game <Sparkles size={12} /></span><button onClick={() => showToast("Take a breath, be kind, and remember — it's only a game.")}><ShieldCheck size={13} /> PLAY KINDLY</button></footer>
        </main>
      </div>

      <AuthDialog key={`${authMode}-${authOpen}`} open={authOpen} mode={authMode} setMode={setAuthMode} onClose={() => setAuthOpen(false)} onSuccess={handleAuthSuccess} showToast={showToast} />
      {toast ? <div className={`toast-message toast-${toast.tone}`} role="status"><span className="toast-icon">{toast.tone === "success" ? <CheckCircle2 size={17} /> : <X size={17} />}</span><span>{toast.message}</span><button onClick={() => setToast(null)} aria-label="Dismiss message"><X size={14} /></button></div> : null}
    </div>
  );
}
