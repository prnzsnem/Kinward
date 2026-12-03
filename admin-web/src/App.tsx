import { useCallback, useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { api, body, ApiError } from "./api";
import type {
  User,
  Family,
  Member,
  Device,
  Policy,
  Invitation,
  Audit,
} from "./api";

type Tab = "Overview" | "Members" | "Devices" | "Policies" | "Activity";
const tabs: Tab[] = ["Overview", "Members", "Devices", "Policies", "Activity"];
const symbols: Record<Tab, string> = {
  Overview: "◫",
  Members: "♧",
  Devices: "▯",
  Policies: "◇",
  Activity: "≋",
};
const human = (value: string) => value.toLowerCase().replaceAll("_", " ");
const date = (value: string) =>
  new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
function Alert({
  children,
  error = false,
}: {
  children: ReactNode;
  error?: boolean;
}) {
  return children ? (
    <div
      role={error ? "alert" : "status"}
      className={`alert ${error ? "error" : ""}`}
    >
      {children}
    </div>
  ) : null;
}
function Brand() {
  return (
    <div className="brand">
      <span className="logo">
        k<span>·</span>
      </span>
      <span>
        kinward<span className="brand-dot">.</span>
      </span>
    </div>
  );
}
function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="empty">
      <span aria-hidden="true">◇</span>
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(false);
  const check = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setUser(await api<User>("/auth/me"));
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401))
        setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void check();
  }, [check]);
  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      setExpired(true);
    };
    window.addEventListener("session-expired", onExpired);
    return () => window.removeEventListener("session-expired", onExpired);
  }, []);
  if (loading)
    return (
      <div className="loading">
        <Brand />
        <p>Opening your workspace…</p>
      </div>
    );
  if (error)
    return (
      <div className="loading">
        <Brand />
        <Alert error>{error}</Alert>
        <button onClick={() => void check()}>Reconnect</button>
      </div>
    );
  if (!user)
    return (
      <Auth
        expired={expired}
        onLogin={(u) => {
          setUser(u);
          setExpired(false);
        }}
      />
    );
  return <Dashboard user={user} onLogout={() => setUser(null)} />;
}
function Auth({
  expired,
  onLogin,
}: {
  expired: boolean;
  onLogin: (u: User) => void;
}) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const fields = new FormData(event.currentTarget);
    try {
      const payload = {
        email: fields.get("email"),
        password: fields.get("password"),
        ...(mode === "register" ? { fullName: fields.get("fullName") } : {}),
      };
      onLogin(
        await api<User>(`/auth/${mode}`, {
          method: "POST",
          body: body(payload),
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-page">
      <section className="auth-story">
        <Brand />
        <div>
          <span className="eyebrow light">
            A LITTLE CLOSER. A LITTLE SAFER.
          </span>
          <h1>
            Digital safety.
            <br />A family effort.
          </h1>
          <p>
            One shared space for the people you care about.
            <br />
            Built on trust, with everyone in control.
          </p>
          <div className="family-illustration" aria-hidden="true">
            <span>S</span>
            <span>♡</span>
            <span>M</span>
            <i>Connected by choice</i>
          </div>
        </div>
        <small>Kinward · Digital safety for the whole family.</small>
      </section>
      <section className="auth-content">
        <form onSubmit={submit} className="auth-form">
          <span className="eyebrow">YOUR FAMILY WORKSPACE</span>
          <h2>
            {mode === "login" ? "Welcome back." : "Start with your family."}
          </h2>
          <p className="muted">
            {mode === "login"
              ? "Sign in to keep everyone connected."
              : "Create your account, then invite your people."}
          </p>
          {expired && (
            <Alert>Your session expired. Sign in again to continue.</Alert>
          )}
          {mode === "register" && (
            <label>
              Full name
              <input
                name="fullName"
                autoComplete="name"
                required
                maxLength={150}
              />
            </label>
          )}
          <label>
            Email address
            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={255}
              placeholder="you@example.com"
            />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              minLength={mode === "register" ? 12 : undefined}
              maxLength={72}
              required
            />
          </label>
          {mode === "register" && (
            <small>At least 12 characters; no more than 72 UTF-8 bytes.</small>
          )}
          <Alert error>{error}</Alert>
          <button className="full" disabled={busy}>
            {busy
              ? "Please wait…"
              : mode === "login"
                ? "Sign in →"
                : "Create account →"}
          </button>
          <button
            type="button"
            className="text-button"
            disabled={busy}
            onClick={() => {
              setMode(mode === "login" ? "register" : "login");
              setError("");
            }}
          >
            {mode === "login"
              ? "New to Kinward? Create an account"
              : "Already have an account? Sign in"}
          </button>
          <p className="local-note">
            Local development edition · Device controls are not connected.
          </p>
        </form>
      </section>
    </main>
  );
}
function Dashboard({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [families, setFamilies] = useState<Family[]>([]);
  const [selected, setSelected] = useState("");
  const [tab, setTab] = useState<Tab>("Overview");
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [invitationCode, setInvitationCode] = useState(() => {
    const code = new URLSearchParams(window.location.hash.slice(1)).get(
      "invite",
    );
    return code && /^[A-Za-z0-9_-]{43}$/.test(code) ? code : "";
  });
  const [showSetup, setShowSetup] = useState(Boolean(invitationCode));
  const [message, setMessage] = useState("");
  const refresh = useCallback(async (preferred?: string) => {
    const list = await api<Family[]>("/families");
    setFamilies(list);
    setSelected((current) =>
      list.some((f) => f.id === (preferred ?? current))
        ? (preferred ?? current)
        : (list[0]?.id ?? ""),
    );
    setLoaded(true);
  }, []);
  useEffect(() => {
    void refresh().catch((e) => {
      setError(e.message);
      setLoaded(true);
    });
  }, [refresh]);
  const family = families.find((f) => f.id === selected);
  async function setup(
    event: FormEvent<HTMLFormElement>,
    kind: "create" | "join",
  ) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const form = event.currentTarget;
    const fields = new FormData(form);
    try {
      const result =
        kind === "create"
          ? await api<{ id: string }>("/families", {
              method: "POST",
              body: body({ name: fields.get("name") }),
            })
          : await api<{ familyId: string }>("/invitations/accept", {
              method: "POST",
              body: body({ token: String(fields.get("token")).trim() }),
            });
      const addDevice =
        kind === "join" &&
        invitationCode &&
        new URLSearchParams(window.location.hash.slice(1)).get("device") ===
          "1";
      if (kind === "join" && invitationCode) {
        window.history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search,
        );
        setInvitationCode("");
      }
      await refresh("id" in result ? result.id : result.familyId);
      setShowSetup(false);
      setTab(addDevice ? "Devices" : "Overview");
      form.reset();
      setMessage(
        kind === "create"
          ? "Your family workspace is ready."
          : "Invitation accepted. Welcome to the family.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    setBusy(true);
    try {
      await api("/auth/logout", { method: "POST" });
      onLogout();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onLogout();
      else setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="layout">
      <aside className="sidebar">
        <Brand />
        <div className="workspace-picker">
          <label>
            FAMILY WORKSPACE
            <select
              aria-label="Family workspace"
              disabled={busy || !families.length}
              value={selected}
              onChange={(e) => {
                setSelected(e.target.value);
                setMessage("");
                setError("");
              }}
            >
              <option value="" disabled>
                Select family
              </option>
              {families.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <nav aria-label="Main navigation">
          {tabs.map((t) => (
            <button
              key={t}
              className={tab === t && !showSetup ? "nav active" : "nav"}
              onClick={() => {
                setTab(t);
                setShowSetup(false);
              }}
              aria-current={tab === t && !showSetup ? "page" : undefined}
            >
              <span aria-hidden="true">{symbols[t]}</span>
              {t}
              {t === "Members" && <span className="nav-dot" />}
            </button>
          ))}
        </nav>
        <button className="add-family" onClick={() => setShowSetup((v) => !v)}>
          ＋ Create or join a family
        </button>
        <div className="sidebar-bottom">
          <div className="local-badge">
            <span /> Local workspace
          </div>
          <p>
            You decide who joins.
            <br />
            Everyone keeps their choice.
          </p>
          <div className="profile">
            <span className="avatar">
              {user.fullName.slice(0, 1).toUpperCase()}
            </span>
            <div>
              <strong>{user.fullName}</strong>
              <small>{user.email}</small>
            </div>
          </div>
          <button
            className="text-button signout"
            onClick={() => void logout()}
            disabled={busy}
          >
            Sign out
          </button>
        </div>
      </aside>
      <main className="main">
        <header>
          <div>
            <div className="breadcrumb">
              Workspace <span>/</span> {showSetup ? "Connect" : tab}
            </div>
            <h1>
              {showSetup || !family
                ? "Make room for your people."
                : tab === "Overview"
                  ? `Hello, ${user.fullName.split(" ")[0]}.`
                  : tab}
            </h1>
            <p className="muted">
              {tab === "Overview" && family && !showSetup
                ? "A little peace of mind starts with staying connected."
                : "Digital safety for the whole family."}
            </p>
          </div>
          <span className="version">
            EARLY ACCESS <b>v0.2</b>
          </span>
        </header>
        <Alert error>{error}</Alert>
        <Alert>{message}</Alert>
        {!loaded ? (
          <p role="status">Loading your families…</p>
        ) : showSetup || !family ? (
          <>
            <section className="welcome-banner">
              <span className="eyebrow light">BETTER, TOGETHER</span>
              <h2>Your family. Your shared space.</h2>
              <p>
                Create a workspace or use the private code from an invitation.
              </p>
            </section>
            <div className="columns setup">
              <section className="panel">
                <h3>Create a family</h3>
                <p className="muted">
                  You’ll become its owner and can invite administrators and
                  members.
                </p>
                <form onSubmit={(e) => void setup(e, "create")}>
                  <label>
                    Family name
                    <input
                      name="name"
                      placeholder="The Mijar family"
                      required
                      maxLength={150}
                    />
                  </label>
                  <button disabled={busy}>Create workspace</button>
                </form>
              </section>
              <section className="panel">
                <h3>Accept an invitation</h3>
                <p className="muted">
                  Use the account matching the invitation’s email address. Codes
                  expire after 48 hours.
                </p>
                <form onSubmit={(e) => void setup(e, "join")}>
                  <label>
                    Private invitation code
                    <input
                      name="token"
                      defaultValue={invitationCode}
                      autoComplete="off"
                      spellCheck={false}
                      required
                      minLength={43}
                      maxLength={43}
                    />
                  </label>
                  <button disabled={busy} className="secondary">
                    Join family
                  </button>
                </form>
              </section>
            </div>
          </>
        ) : (
          <Workspace
            key={family.id}
            family={family}
            user={user}
            tab={tab}
            setTab={setTab}
          />
        )}
        <footer>
          Kinward <span>·</span> Connected by choice. Protected by design.
          <span className="footer-status">
            Device enforcement not connected
          </span>
        </footer>
      </main>
    </div>
  );
}
function Workspace({
  family,
  user,
  tab,
  setTab,
}: {
  family: Family;
  user: User;
  tab: Tab;
  setTab: (t: Tab) => void;
}) {
  const [members, setMembers] = useState<Member[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [invites, setInvites] = useState<Invitation[]>([]);
  const [audit, setAudit] = useState<Audit[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [newInvite, setNewInvite] = useState<{
    email: string;
    token: string;
    emailDelivery?: "SENT" | "FAILED" | "MANUAL";
  } | null>(null);
  const mobileShare = (
    window as Window & {
      ReactNativeWebView?: { postMessage: (message: string) => void };
    }
  ).ReactNativeWebView;
  const admin = family.role !== "MEMBER";
  const owner = family.role === "OWNER";
  const base = `/families/${family.id}`;
  const reload = useCallback(
    async (signal?: AbortSignal) => {
      const options = { signal };
      const [m, d, p, i, a] = await Promise.all([
        api<Member[]>(`${base}/members`, options),
        api<Device[]>(`${base}/devices`, options),
        api<Policy[]>(`${base}/policies`, options),
        admin
          ? api<Invitation[]>(`${base}/invitations`, options)
          : Promise.resolve([]),
        admin ? api<Audit[]>(`${base}/audit`, options) : Promise.resolve([]),
      ]);
      if (!signal?.aborted) {
        setMembers(m);
        setDevices(d);
        setPolicies(p);
        setInvites(i);
        setAudit(a);
        setLoading(false);
      }
    },
    [base, admin],
  );
  useEffect(() => {
    const controller = new AbortController();
    void reload(controller.signal).catch((e) => {
      if (!controller.signal.aborted) {
        setError(e.message);
        setLoading(false);
      }
    });
    return () => controller.abort();
  }, [reload]);
  async function action(operation: () => Promise<void>, success: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await operation();
      await reload();
      setMessage(success);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget,
      fields = new FormData(form);
    await action(async () => {
      setNewInvite(null);
      const result = await api<NonNullable<typeof newInvite>>(
        `${base}/invitations`,
        {
          method: "POST",
          body: body({ email: fields.get("email"), role: fields.get("role") }),
        },
      );
      setNewInvite(result);
      form.reset();
    }, "Invitation created.");
  }
  async function addDevice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget,
      fields = new FormData(form);
    await action(async () => {
      await api(`${base}/devices`, {
        method: "POST",
        body: body({
          deviceName: fields.get("deviceName"),
          platform: fields.get("platform"),
          consentConfirmed: fields.get("consent") === "on",
        }),
      });
      form.reset();
    }, "Device record added. No device controls have been applied.");
  }
  async function addPolicy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget,
      fields = new FormData(form);
    await action(async () => {
      await api(`${base}/policies`, {
        method: "POST",
        body: body({
          name: fields.get("name"),
          rules: Object.fromEntries(
            ["adultContent", "malware", "phishing", "gambling"].map((k) => [
              k,
              fields.get(k) === "on" ? "BLOCK" : "ALLOW",
            ]),
          ),
        }),
      });
      form.reset();
    }, "Policy saved. Enforcement is not connected yet.");
  }
  async function removeMember(member: Member) {
    if (member.userId === user.id) {
      await action(async () => {
        await api(`${base}/leave-requests`, { method: "POST" });
      }, "Leave request sent to the family owner.");
      return;
    }
    const decision = member.leaveRequested ? "Approve departure for" : "Remove";
    if (
      !window.confirm(
        `${decision} ${member.fullName}? Their active device records and consent will be revoked.`,
      )
    )
      return;
    await action(
      async () => {
        await api(`${base}/members/${member.userId}`, { method: "DELETE" });
      },
      member.leaveRequested ? "Departure approved." : "Member removed.",
    );
  }
  const memberList = (
    <div className="member-list">
      {members.map((m) => (
        <div className="member-row" key={m.userId}>
          <span className="avatar">{m.fullName.slice(0, 1).toUpperCase()}</span>
          <div className="person">
            <strong>
              {m.fullName} {m.userId === user.id && <small>(you)</small>}
            </strong>
            <small>{m.email}</small>
            {m.leaveRequested && <small>Leave request pending</small>}
          </div>
          <span className={`pill ${m.role === "OWNER" ? "green" : ""}`}>
            {human(m.role)}
          </span>
          {tab === "Members" && owner && m.role !== "OWNER" && (
            <select
              aria-label={`Role for ${m.fullName}`}
              className="role-select"
              value={m.role}
              disabled={busy}
              onChange={(e) => {
                const role = e.target.value;
                void action(async () => {
                  await api(`${base}/members/${m.userId}`, {
                    method: "PATCH",
                    body: body({ role }),
                  });
                }, "Member role updated.");
              }}
            >
              <option value="MEMBER">Member</option>
              <option value="ADMIN">Administrator</option>
            </select>
          )}
          {tab === "Members" &&
            m.role !== "OWNER" &&
            (owner || m.userId === user.id) && (
              <button
                disabled={busy || (m.userId === user.id && m.leaveRequested)}
                className="danger-text"
                onClick={() => void removeMember(m)}
              >
                {m.userId === user.id
                  ? "Request to leave"
                  : m.leaveRequested
                    ? "Approve departure"
                    : "Remove"}
              </button>
            )}
        </div>
      ))}
    </div>
  );
  if (loading) return <p role="status">Loading {family.name}…</p>;
  return (
    <>
      <Alert error>{error}</Alert>
      <Alert>{message}</Alert>
      {tab === "Overview" && (
        <>
          <section className="welcome-banner">
            <div>
              <span className="eyebrow light">{family.name.toUpperCase()}</span>
              <h2>
                A shared space.
                <br />A stronger connection.
              </h2>
              <p>Bring your people together, with clear roles and choices.</p>
              <button
                className="white-button"
                onClick={() => setTab("Members")}
              >
                Manage family <span>↗</span>
              </button>
            </div>
            <div className="orbit" aria-hidden="true">
              <div className="orbit-ring" />
              <span className="orbit-center">♡</span>
              <span className="orbit-person one">{user.fullName[0]}</span>
              <span className="orbit-person two">✧</span>
              <span className="orbit-label">Your circle, connected</span>
            </div>
          </section>
          <div className="stats">
            {[
              ["Family members", members.length, "People in your circle"],
              ["Device records", devices.length, "Includes inactive records"],
              ["Saved policies", policies.length, "Ready for future setup"],
            ].map(([label, count, note]) => (
              <article key={label}>
                <div className="stat-top">
                  <span>{label}</span>
                  <span className="stat-icon">↗</span>
                </div>
                <strong>{count}</strong>
                <small>{note}</small>
              </article>
            ))}
          </div>
          <div className="columns overview-columns">
            <section className="panel">
              <div className="panel-head">
                <div>
                  <span className="eyebrow">YOUR PEOPLE</span>
                  <h3>Family members</h3>
                </div>
                <button
                  className="text-button"
                  onClick={() => setTab("Members")}
                >
                  View all →
                </button>
              </div>
              {memberList}
            </section>
            <section className="panel trust-panel">
              <span className="trust-icon">♡</span>
              <h3>Trust comes first.</h3>
              <p>
                Members request to leave, and the family owner approves
                departures. Each person can withdraw device consent at any time.
              </p>
              <div className="subtle-note">
                <strong>We’re just getting started</strong>
                <p>
                  Devices and policies are records for now. Protection and
                  remote assistance are not active.
                </p>
              </div>
            </section>
          </div>
        </>
      )}
      {tab === "Members" && (
        <>
          <section className="panel">
            <div className="panel-head">
              <div>
                <h3>Your family circle</h3>
                <p className="muted">
                  Owners manage roles. Administrators can invite members.
                  Everyone can view the family.
                </p>
              </div>
              <span className="pill green">{members.length} members</span>
            </div>
            {memberList}
          </section>
          {admin && (
            <>
              <section className="panel">
                <h3>Invite someone you trust</h3>
                <p className="muted">
                  Private invitations expire in 48 hours. Email the join link or
                  share the code privately with the intended recipient.
                </p>
                <form className="invite-form" onSubmit={(e) => void invite(e)}>
                  <label>
                    Email address
                    <input
                      name="email"
                      type="email"
                      placeholder="family@example.com"
                      required
                      maxLength={255}
                    />
                  </label>
                  <label>
                    Family role
                    <select name="role">
                      <option value="MEMBER">Member</option>
                      {owner && <option value="ADMIN">Administrator</option>}
                    </select>
                  </label>
                  <button disabled={busy}>Create invitation</button>
                </form>
                {newInvite && (
                  <div className="invite-secret">
                    <strong>Private code for {newInvite.email}</strong>
                    {newInvite.emailDelivery === "SENT" && (
                      <p>Invitation accepted by the mail server.</p>
                    )}
                    {newInvite.emailDelivery === "FAILED" && (
                      <p>
                        Email delivery failed. Use your email app or copy the
                        code below.
                      </p>
                    )}
                    <label>
                      Invitation code
                      <input
                        value={newInvite.token}
                        readOnly
                        onFocus={(e) => e.target.select()}
                      />
                    </label>
                    <small>
                      Ask them to sign in with this email and choose “Create or
                      join a family”. This code grants family access; share it
                      privately.
                    </small>
                    <div className="button-row">
                      <button
                        type="button"
                        className="secondary"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(
                              newInvite.token,
                            );
                            setMessage("Invitation code copied.");
                          } catch {
                            setError(
                              "Copy is unavailable. Select the code and copy it manually.",
                            );
                          }
                        }}
                      >
                        Copy code
                      </button>
                      {mobileShare && (
                        <button
                          type="button"
                          className="secondary"
                          onClick={() =>
                            mobileShare.postMessage(
                              JSON.stringify({
                                action: "share-invitation",
                                token: newInvite.token,
                              }),
                            )
                          }
                        >
                          Share with a nearby phone
                        </button>
                      )}
                      <a
                        href={`mailto:${encodeURIComponent(newInvite.email)}?subject=${encodeURIComponent("Join my Kinward family")}&body=${encodeURIComponent(
                          `Open ${window.location.origin}/#invite=${newInvite.token} and sign in with ${newInvite.email} to accept.\n\nInvitation code: ${newInvite.token}\nThis invitation expires in 48 hours.`,
                        )}`}
                      >
                        Open email draft
                      </a>
                      <button
                        className="text-button"
                        onClick={() => setNewInvite(null)}
                      >
                        Dismiss code
                      </button>
                    </div>
                  </div>
                )}
              </section>
              <section className="panel">
                <h3>Invitations</h3>
                {invites.length ? (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Recipient</th>
                          <th>Role</th>
                          <th>Status</th>
                          <th>Expires</th>
                          <th>
                            <span className="sr-only">Actions</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {invites.map((i) => (
                          <tr key={i.id}>
                            <td>{i.email}</td>
                            <td>{human(i.role)}</td>
                            <td>
                              <span
                                className={`pill ${i.status === "PENDING" ? "amber" : ""}`}
                              >
                                {human(i.status)}
                              </span>
                            </td>
                            <td>{date(i.expiresAt)}</td>
                            <td>
                              {i.status === "PENDING" &&
                                (owner || i.createdBy === user.id) && (
                                  <button
                                    className="danger-text"
                                    disabled={busy}
                                    onClick={() =>
                                      void action(async () => {
                                        await api(
                                          `${base}/invitations/${i.id}`,
                                          { method: "DELETE" },
                                        );
                                        setNewInvite(null);
                                      }, "Invitation revoked.")
                                    }
                                  >
                                    Revoke
                                  </button>
                                )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <Empty title="An open invitation">
                    Invite your first family member to get started.
                  </Empty>
                )}
              </section>
            </>
          )}
        </>
      )}
      {tab === "Devices" && (
        <>
          <div className="subtle-note">
            <strong>Device inventory only</strong>
            <p>
              Only owners and administrators can archive device records. Members
              may withdraw their own consent, which marks a record inactive.
              Adding a record does not enroll or control a phone.
            </p>
          </div>
          <section className="panel">
            <h3>Add your device</h3>
            {admin && (
              <p>
                Adding someone else’s phone?{" "}
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setTab("Members")}
                >
                  Invite its owner
                </button>
              </p>
            )}
            <form onSubmit={(e) => void addDevice(e)}>
              <div className="columns">
                <label>
                  Device name
                  <input
                    name="deviceName"
                    placeholder="My Android phone"
                    required
                    maxLength={150}
                  />
                </label>
                <label>
                  Platform
                  <select name="platform">
                    <option value="ANDROID">Android</option>
                    <option value="IOS">iOS</option>
                  </select>
                </label>
              </div>
              <label className="checkbox">
                <input name="consent" type="checkbox" required />
                <span>
                  I own this device and consent to sharing this inventory record
                  with my family. I can withdraw consent at any time; only
                  administrators can remove the record.
                </span>
              </label>
              <button disabled={busy}>Add device record</button>
            </form>
          </section>
          <section className="panel">
            <h3>Family devices</h3>
            {devices.length ? (
              devices.map((d) => (
                <div className="member-row" key={d.id}>
                  <span className="device-icon">▯</span>
                  <div className="person">
                    <strong>{d.deviceName}</strong>
                    <small>
                      {d.platform} ·{" "}
                      {members.find((m) => m.userId === d.userId)?.fullName ??
                        "Family member"}
                    </small>
                  </div>
                  <span className="pill amber">
                    {d.managementStatus === "REVOKED"
                      ? "Consent withdrawn"
                      : "Not enrolled"}
                  </span>
                  {d.userId === user.id && d.managementStatus !== "REVOKED" && (
                    <button
                      disabled={busy}
                      className="danger-text"
                      onClick={() => {
                        if (
                          window.confirm(
                            "Withdraw your consent? This marks the record inactive. An administrator can archive the record.",
                          )
                        )
                          void action(async () => {
                            await api(
                              `${base}/devices/${d.id}/withdraw-consent`,
                              { method: "POST" },
                            );
                          }, "Consent withdrawn. The record is inactive and can be archived by an administrator.");
                      }}
                    >
                      Withdraw consent
                    </button>
                  )}
                  {admin && (
                    <button
                      disabled={busy}
                      className="danger-text"
                      onClick={() => {
                        if (
                          window.confirm(
                            "Archive this device record and end its recorded consent? This affects Kinward records only.",
                          )
                        )
                          void action(async () => {
                            await api(`${base}/devices/${d.id}`, {
                              method: "DELETE",
                            });
                          }, "Device record archived.");
                      }}
                    >
                      Archive record
                    </button>
                  )}
                </div>
              ))
            ) : (
              <Empty title="No devices yet">
                Add a record for your own device when you’re ready.
              </Empty>
            )}
          </section>
        </>
      )}
      {tab === "Policies" && (
        <>
          <div className="subtle-note">
            <strong>Saved settings, not active protection</strong>
            <p>
              These preferences will need a supported device or filtering
              integration before they can be enforced.
            </p>
          </div>
          {admin && (
            <section className="panel">
              <h3>Create a protection policy</h3>
              <form onSubmit={(e) => void addPolicy(e)}>
                <label>
                  Policy name
                  <input
                    name="name"
                    placeholder="Everyday browsing"
                    required
                    maxLength={150}
                  />
                </label>
                <div className="rule-grid">
                  {[
                    ["adultContent", "Adult content"],
                    ["malware", "Malware"],
                    ["phishing", "Phishing"],
                    ["gambling", "Gambling"],
                  ].map(([key, label]) => (
                    <label className="checkbox rule" key={key}>
                      <input name={key} type="checkbox" defaultChecked />
                      <span>Block {label.toLowerCase()}</span>
                    </label>
                  ))}
                </div>
                <button disabled={busy}>Save policy</button>
              </form>
            </section>
          )}
          <section className="panel">
            <h3>Saved policies</h3>
            {policies.length ? (
              policies.map((p) => (
                <div className="policy-card" key={p.id}>
                  <div className="panel-head">
                    <strong>{p.name}</strong>
                    <span className="pill">Version {p.version}</span>
                  </div>
                  <div className="rule-tags">
                    {Object.entries(p.rules).map(([k, v]) => (
                      <span key={k}>
                        {k === "adultContent" ? "Adult content" : k}: {human(v)}
                      </span>
                    ))}
                  </div>
                  <small>Enforcement not connected</small>
                </div>
              ))
            ) : (
              <Empty title="A fresh start">
                {admin
                  ? "Save your first set of protection preferences."
                  : "Your administrators haven’t saved a policy yet."}
              </Empty>
            )}
          </section>
        </>
      )}
      {tab === "Activity" && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Family activity</h3>
              <p className="muted">
                The latest 100 recorded changes to this workspace.
              </p>
            </div>
            {admin && (
              <button
                className="secondary"
                disabled={busy}
                onClick={() =>
                  void action(async () => {}, "Activity refreshed.")
                }
              >
                Refresh
              </button>
            )}
          </div>
          {!admin ? (
            <Empty title="Visible to administrators">
              The owner and administrators can review this family’s activity
              log.
            </Empty>
          ) : (
            audit.map((a) => (
              <div className="activity-row" key={a.id}>
                <span className="activity-dot" />
                <div>
                  <strong>{human(a.action)}</strong>
                  <small>{a.actorName ?? "Former member"}</small>
                </div>
                <time dateTime={a.createdAt}>{date(a.createdAt)}</time>
              </div>
            ))
          )}
        </section>
      )}
    </>
  );
}
