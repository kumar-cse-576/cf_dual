import { useState, useEffect, useRef, useCallback } from "react";

const CODEFORCES_API = "https://codeforces.com/api";

const RATING_BANDS = [800, 900, 1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900, 2000];
const VERDICT_COLORS = { AC: "#22c55e", WA: "#ef4444", TLE: "#f59e0b", MLE: "#a855f7", RE: "#f97316", Pending: "#6b7280" };
const VERDICT_LABELS = { AC: "Accepted", WA: "Wrong Answer", TLE: "Time Limit", MLE: "Memory Limit", RE: "Runtime Error", Pending: "—" };

function generateRoomId() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

function timeAgo(ts) {
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

function formatTime(ms) {
  if (ms <= 0) return "00:00";
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}:${String(m % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

async function fetchCFUser(handle) {
  try {
    const res = await fetch(`${CODEFORCES_API}/user.info?handles=${handle}`);
    const data = await res.json();
    if (data.status === "OK") return data.result[0];
    return null;
  } catch { return null; }
}

async function fetchProblems(minRating, maxRating, count) {
  try {
    const res = await fetch(`${CODEFORCES_API}/problemset.problems`);
    const data = await res.json();
    if (data.status !== "OK") return [];
    const problems = data.result.problems.filter(p =>
      p.rating && p.rating >= minRating && p.rating <= maxRating && p.contestId
    );
    const bands = [];
    const step = Math.floor((maxRating - minRating) / count);
    for (let i = 0; i < count; i++) {
      const lo = minRating + i * step;
      const hi = i === count - 1 ? maxRating : lo + step - 1;
      const pool = problems.filter(p => p.rating >= lo && p.rating <= hi);
      if (pool.length) bands.push(pool[Math.floor(Math.random() * pool.length)]);
    }
    return bands.sort((a, b) => a.rating - b.rating);
  } catch { return []; }
}

function Avatar({ handle, rating, size = 40 }) {
  const color = rating >= 2400 ? "#ff0000" : rating >= 2100 ? "#ff8c00" : rating >= 1900 ? "#aa00aa" : rating >= 1600 ? "#0000ff" : rating >= 1400 ? "#03a89e" : rating >= 1200 ? "#008000" : "#808080";
  return (
    <div style={{ width: size, height: size, borderRadius: "50%", background: color + "22", border: `2px solid ${color}`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, fontSize: size * 0.35, color, flexShrink: 0 }}>
      {handle?.[0]?.toUpperCase() || "?"}
    </div>
  );
}

function RatingBadge({ rating }) {
  const color = rating >= 2400 ? "#ff0000" : rating >= 2100 ? "#ff8c00" : rating >= 1900 ? "#aa00aa" : rating >= 1600 ? "#0000ff" : rating >= 1400 ? "#03a89e" : rating >= 1200 ? "#008000" : "#808080";
  const label = rating >= 2400 ? "Grandmaster" : rating >= 2100 ? "Master" : rating >= 1900 ? "Candidate Master" : rating >= 1600 ? "Expert" : rating >= 1400 ? "Specialist" : rating >= 1200 ? "Pupil" : "Newbie";
  return <span style={{ background: color + "18", color, border: `1px solid ${color}44`, borderRadius: 4, padding: "2px 8px", fontSize: 11, fontWeight: 600, fontFamily: "'JetBrains Mono', monospace" }}>{label} · {rating}</span>;
}

function Screen({ children, style }) {
  return <div style={{ minHeight: "100vh", background: "#0a0e1a", fontFamily: "'Inter', sans-serif", ...style }}>{children}</div>;
}

function Card({ children, style }) {
  return <div style={{ background: "#111827", border: "1px solid #1f2937", borderRadius: 12, padding: "1.5rem", ...style }}>{children}</div>;
}

function Btn({ children, onClick, variant = "primary", size = "md", disabled, style }) {
  const base = { cursor: disabled ? "not-allowed" : "pointer", border: "none", borderRadius: 8, fontWeight: 600, fontFamily: "'Inter', sans-serif", transition: "all 0.15s", opacity: disabled ? 0.5 : 1 };
  const sizes = { sm: { padding: "6px 14px", fontSize: 13 }, md: { padding: "10px 20px", fontSize: 14 }, lg: { padding: "14px 28px", fontSize: 16 } };
  const variants = {
    primary: { background: "#3b82f6", color: "#fff" },
    success: { background: "#22c55e", color: "#fff" },
    danger: { background: "#ef4444", color: "#fff" },
    ghost: { background: "transparent", color: "#9ca3af", border: "1px solid #374151" },
    outline: { background: "transparent", color: "#3b82f6", border: "1px solid #3b82f6" },
  };
  return <button onClick={disabled ? undefined : onClick} style={{ ...base, ...sizes[size], ...variants[variant], ...style }}>{children}</button>;
}

function Input({ value, onChange, placeholder, type = "text", style }) {
  return <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} style={{ background: "#1f2937", border: "1px solid #374151", borderRadius: 8, padding: "10px 14px", color: "#f9fafb", fontSize: 14, fontFamily: "'Inter', sans-serif", outline: "none", width: "100%", boxSizing: "border-box", ...style }} />;
}

export default function App() {
  const [screen, setScreen] = useState("login");
  const [user, setUser] = useState(null);
  const [rooms, setRooms] = useState({});
  const [currentRoom, setCurrentRoom] = useState(null);
  const [loginHandle, setLoginHandle] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");

  const handleLogin = async () => {
    if (!loginHandle.trim()) return;
    setLoginLoading(true);
    setLoginError("");
    const cfUser = await fetchCFUser(loginHandle.trim());
    if (cfUser) {
      setUser(cfUser);
      setScreen("lobby");
    } else {
      setLoginError("Handle not found on Codeforces. Please check and try again.");
    }
    setLoginLoading(false);
  };

  const handleCreateRoom = (config) => {
    const id = generateRoomId();
    const room = {
      id,
      host: user.handle,
      config,
      participants: { [user.handle]: { handle: user.handle, rating: user.rating || 0, rank: user.rank, joined: Date.now(), submissions: {} } },
      status: "waiting",
      problems: [],
      startTime: null,
      createdAt: Date.now(),
    };
    setRooms(r => ({ ...r, [id]: room }));
    setCurrentRoom(id);
    setScreen("room");
  };

  const handleJoinRoom = (id) => {
    const room = rooms[id];
    if (!room) return "Room not found";
    if (room.status === "ended") return "Contest has ended";
    setRooms(r => ({
      ...r,
      [id]: { ...r[id], participants: { ...r[id].participants, [user.handle]: { handle: user.handle, rating: user.rating || 0, rank: user.rank, joined: Date.now(), submissions: {} } } }
    }));
    setCurrentRoom(id);
    setScreen("room");
    return null;
  };

  const handleStartRoom = async () => {
    const room = rooms[currentRoom];
    const { numProblems, minRating, maxRating } = room.config;
    const problems = await fetchProblems(minRating, maxRating, numProblems);
    setRooms(r => ({ ...r, [currentRoom]: { ...r[currentRoom], status: "running", problems, startTime: Date.now() } }));
  };

  const handleSubmit = (problemIdx, verdict) => {
    const now = Date.now();
    const room = rooms[currentRoom];
    setRooms(r => ({
      ...r,
      [currentRoom]: {
        ...r[currentRoom],
        participants: {
          ...r[currentRoom].participants,
          [user.handle]: {
            ...r[currentRoom].participants[user.handle],
            submissions: {
              ...r[currentRoom].participants[user.handle].submissions,
              [problemIdx]: { verdict, time: now, attempts: (r[currentRoom].participants[user.handle].submissions[problemIdx]?.attempts || 0) + 1 }
            }
          }
        }
      }
    }));
  };

  const handleEndRoom = () => {
    setRooms(r => ({ ...r, [currentRoom]: { ...r[currentRoom], status: "ended" } }));
  };

  const room = rooms[currentRoom];

  if (screen === "login") return <LoginScreen handle={loginHandle} setHandle={setLoginHandle} onLogin={handleLogin} loading={loginLoading} error={loginError} />;
  if (screen === "lobby") return <LobbyScreen user={user} rooms={rooms} onCreateRoom={() => setScreen("create")} onJoinRoom={handleJoinRoom} />;
  if (screen === "create") return <CreateRoomScreen user={user} onBack={() => setScreen("lobby")} onCreate={handleCreateRoom} />;
  if (screen === "room" && room) {
    if (room.status === "waiting") return <WaitingRoom user={user} room={room} onStart={handleStartRoom} onBack={() => setScreen("lobby")} />;
    if (room.status === "running") return <ContestRoom user={user} room={room} onSubmit={handleSubmit} onEnd={handleEndRoom} />;
    if (room.status === "ended") return <ResultsScreen user={user} room={room} onBack={() => setScreen("lobby")} />;
  }
  return <Screen><div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", color: "#9ca3af" }}>Loading...</div></Screen>;
}

function LoginScreen({ handle, setHandle, onLogin, loading, error }) {
  return (
    <Screen style={{ display: "flex", alignItems: "center", justifyContent: "center", background: "#070b14" }}>
      <div style={{ width: "100%", maxWidth: 440, padding: "0 1.5rem" }}>
        <div style={{ textAlign: "center", marginBottom: "2.5rem" }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 10, marginBottom: "1rem" }}>
            <svg width="40" height="40" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" fill="#1d4ed8" /><text x="20" y="26" textAnchor="middle" fill="white" fontSize="18" fontWeight="bold" fontFamily="monospace">CF</text></svg>
            <span style={{ fontSize: 28, fontWeight: 800, color: "#f9fafb", letterSpacing: "-0.5px" }}>Duel<span style={{ color: "#3b82f6" }}>.</span>io</span>
          </div>
          <p style={{ color: "#6b7280", fontSize: 15, margin: 0 }}>Competitive programming duels with your friends</p>
        </div>
        <Card style={{ padding: "2rem" }}>
          <h2 style={{ color: "#f9fafb", fontSize: 18, fontWeight: 700, margin: "0 0 1.5rem" }}>Login with Codeforces</h2>
          <div style={{ marginBottom: "1rem" }}>
            <label style={{ color: "#9ca3af", fontSize: 13, display: "block", marginBottom: 6 }}>Your CF Handle</label>
            <Input value={handle} onChange={setHandle} placeholder="e.g. tourist" onKeyDown={e => e.key === "Enter" && onLogin()} />
          </div>
          {error && <div style={{ background: "#ef444418", border: "1px solid #ef444440", borderRadius: 8, padding: "10px 14px", color: "#f87171", fontSize: 13, marginBottom: "1rem" }}>{error}</div>}
          <Btn onClick={onLogin} size="lg" disabled={loading || !handle.trim()} style={{ width: "100%" }}>
            {loading ? "Verifying..." : "Continue →"}
          </Btn>
          <p style={{ color: "#4b5563", fontSize: 12, textAlign: "center", marginTop: "1rem", marginBottom: 0 }}>We fetch your public profile from codeforces.com</p>
        </Card>
        <div style={{ marginTop: "2rem", display: "flex", justifyContent: "center", gap: "2rem" }}>
          {["No registration", "Real CF problems", "Live leaderboard"].map(f => (
            <div key={f} style={{ color: "#4b5563", fontSize: 12, display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ color: "#22c55e" }}>✓</span> {f}
            </div>
          ))}
        </div>
      </div>
    </Screen>
  );
}

function LobbyScreen({ user, rooms, onCreateRoom, onJoinRoom }) {
  const [joinId, setJoinId] = useState("");
  const [joinError, setJoinError] = useState("");

  const handleJoin = () => {
    const err = onJoinRoom(joinId.toUpperCase().trim());
    if (err) setJoinError(err);
  };

  const openRooms = Object.values(rooms).filter(r => r.status !== "ended");

  return (
    <Screen>
      <div style={{ maxWidth: 900, margin: "0 auto", padding: "2rem 1.5rem" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "2rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ fontSize: 22, fontWeight: 800, color: "#f9fafb", letterSpacing: "-0.5px" }}>Duel<span style={{ color: "#3b82f6" }}>.</span>io</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <Avatar handle={user.handle} rating={user.rating || 0} size={36} />
            <div>
              <div style={{ color: "#f9fafb", fontWeight: 600, fontSize: 14 }}>{user.handle}</div>
              <RatingBadge rating={user.rating || 0} />
            </div>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem", marginBottom: "2rem" }}>
          <Card style={{ background: "linear-gradient(135deg, #1e3a5f, #111827)", border: "1px solid #2563eb44" }}>
            <h3 style={{ color: "#f9fafb", fontSize: 16, fontWeight: 700, margin: "0 0 0.5rem" }}>Create a Room</h3>
            <p style={{ color: "#6b7280", fontSize: 13, margin: "0 0 1.25rem" }}>Set up a duel, invite friends via room ID</p>
            <Btn onClick={onCreateRoom} style={{ width: "100%" }}>Create Room</Btn>
          </Card>
          <Card style={{ background: "linear-gradient(135deg, #1e3a2f, #111827)", border: "1px solid #22c55e44" }}>
            <h3 style={{ color: "#f9fafb", fontSize: 16, fontWeight: 700, margin: "0 0 0.5rem" }}>Join a Room</h3>
            <p style={{ color: "#6b7280", fontSize: 13, margin: "0 0 0.75rem" }}>Enter the 6-character room ID</p>
            <div style={{ display: "flex", gap: 8 }}>
              <Input value={joinId} onChange={v => { setJoinId(v.toUpperCase()); setJoinError(""); }} placeholder="ROOM ID" style={{ fontFamily: "'JetBrains Mono', monospace", letterSpacing: 2 }} />
              <Btn onClick={handleJoin} variant="success" disabled={!joinId.trim()}>Join</Btn>
            </div>
            {joinError && <div style={{ color: "#f87171", fontSize: 12, marginTop: 6 }}>{joinError}</div>}
          </Card>
        </div>

        {openRooms.length > 0 && (
          <div>
            <h3 style={{ color: "#9ca3af", fontSize: 13, fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: "1rem" }}>Active Rooms</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {openRooms.map(room => (
                <Card key={room.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "1rem 1.25rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                    <div style={{ fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, color: "#3b82f6", fontSize: 16, letterSpacing: 2 }}>{room.id}</div>
                    <div>
                      <div style={{ color: "#f9fafb", fontSize: 14, fontWeight: 600 }}>Hosted by {room.host}</div>
                      <div style={{ color: "#6b7280", fontSize: 12 }}>{Object.keys(room.participants).length} participant(s) · Rating {room.config.minRating}–{room.config.maxRating} · {room.config.numProblems} problems</div>
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{ padding: "4px 10px", background: room.status === "running" ? "#22c55e20" : "#f59e0b20", color: room.status === "running" ? "#22c55e" : "#f59e0b", borderRadius: 6, fontSize: 12, fontWeight: 600 }}>
                      {room.status === "running" ? "● LIVE" : "Waiting"}
                    </div>
                    <Btn onClick={() => onJoinRoom(room.id)} size="sm" variant="ghost">Join</Btn>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}
        {openRooms.length === 0 && (
          <div style={{ textAlign: "center", padding: "3rem", color: "#4b5563" }}>
            <div style={{ fontSize: 40, marginBottom: "1rem" }}>🏆</div>
            <div style={{ fontSize: 15, fontWeight: 500, color: "#6b7280" }}>No active rooms yet</div>
            <div style={{ fontSize: 13, marginTop: 4 }}>Create one and challenge your friends!</div>
          </div>
        )}
      </div>
    </Screen>
  );
}

function CreateRoomScreen({ user, onBack, onCreate }) {
  const [numProblems, setNumProblems] = useState(5);
  const [minRating, setMinRating] = useState(800);
  const [maxRating, setMaxRating] = useState(1600);
  const [duration, setDuration] = useState(60);

  const bands = [];
  const step = Math.floor((maxRating - minRating) / numProblems);
  for (let i = 0; i < numProblems; i++) {
    const lo = minRating + i * step;
    const hi = i === numProblems - 1 ? maxRating : lo + step - 1;
    bands.push({ lo, hi });
  }

  return (
    <Screen>
      <div style={{ maxWidth: 600, margin: "0 auto", padding: "2rem 1.5rem" }}>
        <button onClick={onBack} style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 14, marginBottom: "1.5rem", display: "flex", alignItems: "center", gap: 6 }}>← Back to Lobby</button>
        <h2 style={{ color: "#f9fafb", fontSize: 22, fontWeight: 800, margin: "0 0 1.5rem" }}>Create a Room</h2>
        <Card style={{ marginBottom: "1rem" }}>
          <h3 style={{ color: "#9ca3af", fontSize: 12, fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase", margin: "0 0 1rem" }}>Problem Settings</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", marginBottom: "1rem" }}>
            <div>
              <label style={{ color: "#9ca3af", fontSize: 13, display: "block", marginBottom: 6 }}>Min Rating</label>
              <select value={minRating} onChange={e => setMinRating(+e.target.value)} style={{ background: "#1f2937", border: "1px solid #374151", borderRadius: 8, padding: "10px 14px", color: "#f9fafb", fontSize: 14, width: "100%", outline: "none" }}>
                {RATING_BANDS.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div>
              <label style={{ color: "#9ca3af", fontSize: 13, display: "block", marginBottom: 6 }}>Max Rating</label>
              <select value={maxRating} onChange={e => setMaxRating(+e.target.value)} style={{ background: "#1f2937", border: "1px solid #374151", borderRadius: 8, padding: "10px 14px", color: "#f9fafb", fontSize: 14, width: "100%", outline: "none" }}>
                {RATING_BANDS.filter(r => r > minRating).map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
          </div>
          <div style={{ marginBottom: "1rem" }}>
            <label style={{ color: "#9ca3af", fontSize: 13, display: "block", marginBottom: 6 }}>Number of Problems: <strong style={{ color: "#f9fafb" }}>{numProblems}</strong></label>
            <input type="range" min={3} max={8} value={numProblems} onChange={e => setNumProblems(+e.target.value)} style={{ width: "100%", accentColor: "#3b82f6" }} />
          </div>
          <div style={{ marginBottom: "1rem" }}>
            <label style={{ color: "#9ca3af", fontSize: 13, display: "block", marginBottom: 6 }}>Duration: <strong style={{ color: "#f9fafb" }}>{duration} min</strong></label>
            <input type="range" min={30} max={180} step={15} value={duration} onChange={e => setDuration(+e.target.value)} style={{ width: "100%", accentColor: "#3b82f6" }} />
          </div>
        </Card>
        <Card style={{ marginBottom: "1.5rem" }}>
          <h3 style={{ color: "#9ca3af", fontSize: 12, fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase", margin: "0 0 1rem" }}>Problem Distribution Preview</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {bands.map((b, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ width: 24, height: 24, borderRadius: "50%", background: "#1f2937", border: "1px solid #374151", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, color: "#6b7280", flexShrink: 0 }}>{i + 1}</div>
                <div style={{ flex: 1, height: 8, borderRadius: 4, background: "#1f2937", overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${((b.lo - minRating) / (maxRating - minRating)) * 100 + ((b.hi - b.lo) / (maxRating - minRating)) * 100}%`, background: `hsl(${210 + i * 25}, 80%, 60%)`, borderRadius: 4 }} />
                </div>
                <div style={{ color: "#6b7280", fontSize: 12, fontFamily: "'JetBrains Mono', monospace", minWidth: 90, textAlign: "right" }}>{b.lo}–{b.hi}</div>
              </div>
            ))}
          </div>
        </Card>
        <Btn onClick={() => onCreate({ numProblems, minRating, maxRating, duration })} size="lg" style={{ width: "100%" }}>Create Room & Get ID →</Btn>
      </div>
    </Screen>
  );
}

function WaitingRoom({ user, room, onStart, onBack }) {
  const [copied, setCopied] = useState(false);
  const copyId = () => {
    navigator.clipboard.writeText(room.id).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  };
  const isHost = room.host === user.handle;
  const participants = Object.values(room.participants);

  return (
    <Screen>
      <div style={{ maxWidth: 700, margin: "0 auto", padding: "2rem 1.5rem" }}>
        <button onClick={onBack} style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 14, marginBottom: "1.5rem" }}>← Back to Lobby</button>
        <div style={{ textAlign: "center", marginBottom: "2rem" }}>
          <div style={{ color: "#9ca3af", fontSize: 13, marginBottom: 6 }}>ROOM ID — Share with friends to join</div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12 }}>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 40, fontWeight: 800, color: "#3b82f6", letterSpacing: "0.2em" }}>{room.id}</div>
            <button onClick={copyId} style={{ background: copied ? "#22c55e20" : "#1f2937", border: "1px solid #374151", borderRadius: 8, padding: "8px 16px", color: copied ? "#22c55e" : "#9ca3af", cursor: "pointer", fontSize: 13 }}>
              {copied ? "✓ Copied!" : "Copy"}
            </button>
          </div>
        </div>
        <Card style={{ marginBottom: "1.5rem" }}>
          <h3 style={{ color: "#9ca3af", fontSize: 12, fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase", margin: "0 0 1rem" }}>Participants ({participants.length})</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {participants.map(p => (
              <div key={p.handle} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <Avatar handle={p.handle} rating={p.rating || 0} size={36} />
                <div style={{ flex: 1 }}>
                  <div style={{ color: "#f9fafb", fontWeight: 600, fontSize: 14 }}>{p.handle} {room.host === p.handle && <span style={{ color: "#f59e0b", fontSize: 11 }}>HOST</span>}</div>
                  <RatingBadge rating={p.rating || 0} />
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card style={{ marginBottom: "1.5rem" }}>
          <h3 style={{ color: "#9ca3af", fontSize: 12, fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase", margin: "0 0 1rem" }}>Contest Config</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "1rem", textAlign: "center" }}>
            {[["Problems", room.config.numProblems], ["Rating Range", `${room.config.minRating}–${room.config.maxRating}`], ["Duration", `${room.config.duration} min`]].map(([label, val]) => (
              <div key={label} style={{ background: "#1f2937", borderRadius: 8, padding: "12px" }}>
                <div style={{ color: "#6b7280", fontSize: 12, marginBottom: 4 }}>{label}</div>
                <div style={{ color: "#f9fafb", fontWeight: 700, fontSize: 16 }}>{val}</div>
              </div>
            ))}
          </div>
        </Card>
        {isHost ? (
          <Btn onClick={onStart} size="lg" variant="success" style={{ width: "100%" }}>Start Contest →</Btn>
        ) : (
          <div style={{ textAlign: "center", padding: "1rem", background: "#1f2937", borderRadius: 8, color: "#6b7280", fontSize: 14 }}>Waiting for {room.host} to start the contest...</div>
        )}
      </div>
    </Screen>
  );
}

function ContestRoom({ user, room, onSubmit, onEnd }) {
  const endTime = room.startTime + room.config.duration * 60 * 1000;
  const [timeLeft, setTimeLeft] = useState(endTime - Date.now());
  const [selectedProb, setSelectedProb] = useState(0);
  const [submitPanel, setSubmitPanel] = useState(false);
  const [tab, setTab] = useState("problems");
  const timerRef = useRef();

  useEffect(() => {
    timerRef.current = setInterval(() => {
      const left = endTime - Date.now();
      setTimeLeft(left);
      if (left <= 0) { clearInterval(timerRef.current); onEnd(); }
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [endTime]);

  const mySubmissions = room.participants[user.handle]?.submissions || {};
  const problems = room.problems;
  const problem = problems[selectedProb];
  const participants = Object.values(room.participants);
  const isHost = room.host === user.handle;

  const scores = participants.map(p => {
    const subs = p.submissions || {};
    let solved = 0, penalty = 0;
    problems.forEach((prob, i) => {
      const s = subs[i];
      if (s?.verdict === "AC") { solved++; penalty += Math.floor((s.time - room.startTime) / 60000) + (s.attempts - 1) * 20; }
    });
    return { ...p, solved, penalty };
  }).sort((a, b) => b.solved - a.solved || a.penalty - b.penalty);

  const urgent = timeLeft < 5 * 60 * 1000;

  return (
    <Screen>
      <div style={{ display: "flex", flexDirection: "column", height: "100vh" }}>
        {/* Header */}
        <div style={{ background: "#0d1117", borderBottom: "1px solid #1f2937", padding: "0.75rem 1.5rem", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <span style={{ fontWeight: 800, color: "#f9fafb", fontSize: 16 }}>Duel<span style={{ color: "#3b82f6" }}>.</span>io</span>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", color: "#6b7280", fontSize: 12, letterSpacing: 1 }}>ROOM {room.id}</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ background: urgent ? "#ef444420" : "#1f2937", border: `1px solid ${urgent ? "#ef4444" : "#374151"}`, borderRadius: 8, padding: "6px 16px", fontFamily: "'JetBrains Mono', monospace", fontSize: 20, fontWeight: 700, color: urgent ? "#ef4444" : "#f9fafb", minWidth: 100, textAlign: "center" }}>
              {formatTime(timeLeft)}
            </div>
            {isHost && <Btn onClick={onEnd} variant="danger" size="sm">End</Btn>}
          </div>
        </div>

        <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
          {/* Problem sidebar */}
          <div style={{ width: 200, background: "#0d1117", borderRight: "1px solid #1f2937", display: "flex", flexDirection: "column", overflowY: "auto" }}>
            <div style={{ padding: "0.75rem 1rem", borderBottom: "1px solid #1f2937" }}>
              <div style={{ color: "#6b7280", fontSize: 11, fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase" }}>Problems</div>
            </div>
            {problems.map((p, i) => {
              const sub = mySubmissions[i];
              const verdictColor = sub ? VERDICT_COLORS[sub.verdict] : "#374151";
              return (
                <button key={i} onClick={() => setSelectedProb(i)} style={{ background: selectedProb === i ? "#1f2937" : "transparent", border: "none", borderLeft: `3px solid ${verdictColor}`, padding: "10px 14px", cursor: "pointer", textAlign: "left", borderBottom: "1px solid #111827" }}>
                  <div style={{ color: "#9ca3af", fontSize: 11, marginBottom: 2 }}>Problem {String.fromCharCode(65 + i)}</div>
                  <div style={{ color: "#f9fafb", fontSize: 12, fontWeight: 600 }}>{p.name?.slice(0, 20)}{p.name?.length > 20 ? "…" : ""}</div>
                  <div style={{ color: "#6b7280", fontSize: 11 }}>★ {p.rating}</div>
                  {sub && <div style={{ color: verdictColor, fontSize: 10, fontWeight: 600, marginTop: 2 }}>{sub.verdict}</div>}
                </button>
              );
            })}
          </div>

          {/* Main content */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
            <div style={{ display: "flex", borderBottom: "1px solid #1f2937" }}>
              {["problems", "leaderboard"].map(t => (
                <button key={t} onClick={() => setTab(t)} style={{ background: tab === t ? "#1f2937" : "transparent", border: "none", borderBottom: `2px solid ${tab === t ? "#3b82f6" : "transparent"}`, padding: "10px 20px", color: tab === t ? "#f9fafb" : "#6b7280", cursor: "pointer", fontSize: 14, fontWeight: 500, textTransform: "capitalize" }}>
                  {t}
                </button>
              ))}
            </div>
            <div style={{ flex: 1, overflowY: "auto", padding: "1.5rem" }}>
              {tab === "problems" && problem && (
                <div>
                  <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: "1.5rem" }}>
                    <div>
                      <div style={{ color: "#6b7280", fontSize: 12, marginBottom: 4 }}>Problem {String.fromCharCode(65 + selectedProb)}</div>
                      <h2 style={{ color: "#f9fafb", fontSize: 20, fontWeight: 700, margin: "0 0 8px" }}>{problem.name}</h2>
                      <div style={{ display: "flex", gap: 8 }}>
                        <span style={{ background: "#3b82f620", color: "#60a5fa", borderRadius: 4, padding: "2px 8px", fontSize: 12 }}>★ {problem.rating}</span>
                        {problem.tags?.slice(0, 3).map(t => <span key={t} style={{ background: "#1f2937", color: "#6b7280", borderRadius: 4, padding: "2px 8px", fontSize: 11 }}>{t}</span>)}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
                      <a href={`https://codeforces.com/problemset/problem/${problem.contestId}/${problem.index}`} target="_blank" rel="noreferrer" style={{ background: "#1f2937", border: "1px solid #374151", borderRadius: 8, padding: "8px 16px", color: "#9ca3af", textDecoration: "none", fontSize: 13 }}>Open on CF ↗</a>
                      {!mySubmissions[selectedProb] || mySubmissions[selectedProb]?.verdict !== "AC" ? (
                        <Btn onClick={() => setSubmitPanel(true)} variant="primary" size="sm">Submit</Btn>
                      ) : (
                        <div style={{ background: "#22c55e20", border: "1px solid #22c55e44", borderRadius: 8, padding: "8px 16px", color: "#22c55e", fontSize: 13, fontWeight: 600 }}>✓ Solved</div>
                      )}
                    </div>
                  </div>
                  <Card style={{ background: "#0d1117", border: "1px solid #1f2937" }}>
                    <p style={{ color: "#9ca3af", fontSize: 14, lineHeight: 1.7, margin: 0 }}>
                      Open the problem on Codeforces to read the full statement, write your solution there, and come back here to submit your verdict.
                    </p>
                    <div style={{ marginTop: "1rem", display: "flex", gap: 8 }}>
                      {mySubmissions[selectedProb] && (
                        <div style={{ padding: "6px 12px", background: VERDICT_COLORS[mySubmissions[selectedProb].verdict] + "20", border: `1px solid ${VERDICT_COLORS[mySubmissions[selectedProb].verdict]}44`, borderRadius: 6, color: VERDICT_COLORS[mySubmissions[selectedProb].verdict], fontSize: 12, fontWeight: 600 }}>
                          Last: {mySubmissions[selectedProb].verdict} · Attempt #{mySubmissions[selectedProb].attempts}
                        </div>
                      )}
                    </div>
                  </Card>
                </div>
              )}
              {tab === "leaderboard" && (
                <div>
                  <h3 style={{ color: "#f9fafb", fontSize: 16, fontWeight: 700, margin: "0 0 1.25rem" }}>Live Standings</h3>
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: "0 6px" }}>
                      <thead>
                        <tr>
                          <th style={{ color: "#4b5563", fontSize: 11, fontWeight: 600, textAlign: "left", padding: "0 12px", letterSpacing: "0.05em" }}>#</th>
                          <th style={{ color: "#4b5563", fontSize: 11, fontWeight: 600, textAlign: "left", padding: "0 12px", letterSpacing: "0.05em" }}>HANDLE</th>
                          {problems.map((p, i) => <th key={i} style={{ color: "#4b5563", fontSize: 11, fontWeight: 600, padding: "0 12px", letterSpacing: "0.05em", textAlign: "center" }}>{String.fromCharCode(65 + i)}</th>)}
                          <th style={{ color: "#4b5563", fontSize: 11, fontWeight: 600, textAlign: "right", padding: "0 12px", letterSpacing: "0.05em" }}>SOLVED</th>
                          <th style={{ color: "#4b5563", fontSize: 11, fontWeight: 600, textAlign: "right", padding: "0 12px", letterSpacing: "0.05em" }}>PENALTY</th>
                        </tr>
                      </thead>
                      <tbody>
                        {scores.map((p, rank) => (
                          <tr key={p.handle} style={{ background: p.handle === user.handle ? "#1e3a5f20" : "#111827" }}>
                            <td style={{ padding: "10px 12px", color: rank === 0 ? "#fbbf24" : "#6b7280", fontWeight: 700, fontSize: 14, borderRadius: "8px 0 0 8px" }}>{rank + 1}</td>
                            <td style={{ padding: "10px 12px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                <Avatar handle={p.handle} rating={p.rating} size={28} />
                                <span style={{ color: "#f9fafb", fontWeight: 600, fontSize: 14 }}>{p.handle}</span>
                                {p.handle === user.handle && <span style={{ background: "#3b82f620", color: "#60a5fa", borderRadius: 4, padding: "1px 6px", fontSize: 10 }}>you</span>}
                              </div>
                            </td>
                            {problems.map((_, i) => {
                              const sub = p.submissions[i];
                              const color = sub ? VERDICT_COLORS[sub.verdict] : "#374151";
                              return (
                                <td key={i} style={{ padding: "10px 12px", textAlign: "center" }}>
                                  {sub ? (
                                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                                      <span style={{ background: color + "20", color, borderRadius: 4, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>{sub.verdict}</span>
                                      {sub.attempts > 1 && <span style={{ color: "#6b7280", fontSize: 10 }}>-{sub.attempts - 1} WA</span>}
                                    </div>
                                  ) : <span style={{ color: "#374151", fontSize: 16 }}>—</span>}
                                </td>
                              );
                            })}
                            <td style={{ padding: "10px 12px", textAlign: "right", color: "#22c55e", fontWeight: 700, fontSize: 16 }}>{p.solved}</td>
                            <td style={{ padding: "10px 12px", textAlign: "right", color: "#6b7280", fontSize: 13, borderRadius: "0 8px 8px 0" }}>{p.penalty}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Submit Modal */}
      {submitPanel && (
        <div style={{ position: "absolute", inset: 0, background: "#00000088", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100 }}>
          <Card style={{ width: 400, padding: "2rem" }}>
            <h3 style={{ color: "#f9fafb", fontSize: 16, fontWeight: 700, margin: "0 0 1rem" }}>Submit for Problem {String.fromCharCode(65 + selectedProb)}</h3>
            <p style={{ color: "#6b7280", fontSize: 13, margin: "0 0 1.25rem" }}>Select the verdict you received on Codeforces for your submission:</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: "1.5rem" }}>
              {["AC", "WA", "TLE", "MLE", "RE"].map(v => (
                <button key={v} onClick={() => { onSubmit(selectedProb, v); setSubmitPanel(false); }} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "#1f2937", border: `1px solid ${VERDICT_COLORS[v]}44`, borderRadius: 8, padding: "12px 16px", cursor: "pointer", transition: "all 0.15s" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{ width: 10, height: 10, borderRadius: "50%", background: VERDICT_COLORS[v] }} />
                    <span style={{ color: "#f9fafb", fontWeight: 600, fontSize: 14, fontFamily: "'JetBrains Mono', monospace" }}>{v}</span>
                  </div>
                  <span style={{ color: "#6b7280", fontSize: 13 }}>{VERDICT_LABELS[v]}</span>
                </button>
              ))}
            </div>
            <Btn onClick={() => setSubmitPanel(false)} variant="ghost" style={{ width: "100%" }}>Cancel</Btn>
          </Card>
        </div>
      )}
    </Screen>
  );
}

function ResultsScreen({ user, room, onBack }) {
  const participants = Object.values(room.participants);
  const problems = room.problems;

  const scores = participants.map(p => {
    const subs = p.submissions || {};
    let solved = 0, penalty = 0, totalTime = 0;
    problems.forEach((_, i) => {
      const s = subs[i];
      if (s?.verdict === "AC") { solved++; penalty += Math.floor((s.time - room.startTime) / 60000) + (s.attempts - 1) * 20; totalTime = Math.max(totalTime, s.time - room.startTime); }
    });
    return { ...p, solved, penalty, totalTime };
  }).sort((a, b) => b.solved - a.solved || a.penalty - b.penalty);

  const medals = ["🥇", "🥈", "🥉"];

  return (
    <Screen>
      <div style={{ maxWidth: 800, margin: "0 auto", padding: "2rem 1.5rem" }}>
        <div style={{ textAlign: "center", marginBottom: "2rem" }}>
          <div style={{ fontSize: 48, marginBottom: "0.5rem" }}>🏆</div>
          <h1 style={{ color: "#f9fafb", fontSize: 28, fontWeight: 800, margin: "0 0 0.5rem" }}>Contest Ended</h1>
          <div style={{ color: "#6b7280", fontSize: 14 }}>Room {room.id} · {room.config.numProblems} problems · {room.config.duration} min</div>
        </div>

        {/* Podium */}
        {scores.length > 0 && (
          <div style={{ display: "flex", justifyContent: "center", gap: "1rem", marginBottom: "2rem" }}>
            {scores.slice(0, 3).map((p, i) => (
              <Card key={p.handle} style={{ textAlign: "center", padding: "1.25rem", flex: 1, maxWidth: 200, border: i === 0 ? "1px solid #fbbf2444" : "1px solid #1f2937", background: i === 0 ? "#1a160a" : "#111827" }}>
                <div style={{ fontSize: 28, marginBottom: 6 }}>{medals[i] || `#${i + 1}`}</div>
                <Avatar handle={p.handle} rating={p.rating} size={44} />
                <div style={{ color: "#f9fafb", fontWeight: 700, fontSize: 14, marginTop: 8 }}>{p.handle}</div>
                <div style={{ color: "#22c55e", fontWeight: 700, fontSize: 20 }}>{p.solved}</div>
                <div style={{ color: "#6b7280", fontSize: 12 }}>solved</div>
              </Card>
            ))}
          </div>
        )}

        <Card style={{ marginBottom: "1.5rem" }}>
          <h3 style={{ color: "#f9fafb", fontSize: 16, fontWeight: 700, margin: "0 0 1.25rem" }}>Final Standings</h3>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: "0 6px" }}>
              <thead>
                <tr>
                  <th style={{ color: "#4b5563", fontSize: 11, fontWeight: 600, textAlign: "left", padding: "0 12px", letterSpacing: "0.05em" }}>#</th>
                  <th style={{ color: "#4b5563", fontSize: 11, fontWeight: 600, textAlign: "left", padding: "0 12px" }}>HANDLE</th>
                  {problems.map((p, i) => <th key={i} style={{ color: "#4b5563", fontSize: 11, fontWeight: 600, padding: "0 12px", textAlign: "center" }}>{String.fromCharCode(65 + i)}</th>)}
                  <th style={{ color: "#4b5563", fontSize: 11, fontWeight: 600, textAlign: "right", padding: "0 12px" }}>SOLVED</th>
                  <th style={{ color: "#4b5563", fontSize: 11, fontWeight: 600, textAlign: "right", padding: "0 12px" }}>PENALTY</th>
                </tr>
              </thead>
              <tbody>
                {scores.map((p, rank) => (
                  <tr key={p.handle} style={{ background: p.handle === user.handle ? "#1e3a5f20" : "#0d1117" }}>
                    <td style={{ padding: "10px 12px", color: rank === 0 ? "#fbbf24" : rank === 1 ? "#d1d5db" : rank === 2 ? "#cd7f32" : "#6b7280", fontWeight: 700, fontSize: 16, borderRadius: "8px 0 0 8px" }}>{medals[rank] || rank + 1}</td>
                    <td style={{ padding: "10px 12px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <Avatar handle={p.handle} rating={p.rating} size={28} />
                        <span style={{ color: "#f9fafb", fontWeight: 600, fontSize: 14 }}>{p.handle}</span>
                        {p.handle === user.handle && <span style={{ background: "#3b82f620", color: "#60a5fa", borderRadius: 4, padding: "1px 6px", fontSize: 10 }}>you</span>}
                      </div>
                    </td>
                    {problems.map((_, i) => {
                      const sub = p.submissions[i];
                      const color = sub ? VERDICT_COLORS[sub.verdict] : "#374151";
                      return (
                        <td key={i} style={{ padding: "10px 12px", textAlign: "center" }}>
                          {sub ? (
                            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                              <span style={{ background: color + "20", color, borderRadius: 4, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>{sub.verdict}</span>
                              {sub.verdict === "AC" && <span style={{ color: "#6b7280", fontSize: 10, marginTop: 2 }}>{Math.floor((sub.time - room.startTime) / 60000)}m</span>}
                            </div>
                          ) : <span style={{ color: "#374151" }}>—</span>}
                        </td>
                      );
                    })}
                    <td style={{ padding: "10px 12px", textAlign: "right", color: "#22c55e", fontWeight: 700, fontSize: 16 }}>{p.solved}</td>
                    <td style={{ padding: "10px 12px", textAlign: "right", color: "#6b7280", fontSize: 13, borderRadius: "0 8px 8px 0" }}>{p.penalty}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div style={{ display: "flex", justifyContent: "center", gap: 12 }}>
          <Btn onClick={onBack} size="lg">Back to Lobby</Btn>
        </div>
      </div>
    </Screen>
  );
}

