import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js";
import type { Database } from "./types";

type TableName = keyof Database["public"]["Tables"];
type RowRecord = Record<string, unknown>;

interface MockUserRecord {
  id: string;
  email: string;
  password: string;
  user_metadata: Record<string, unknown>;
}

interface MockDbState {
  users: MockUserRecord[];
  currentUserId: string | null;
  tables: Record<TableName, RowRecord[]>;
}

const STORAGE_KEY = "our_movie_corner_mock_db_v1";

function emptyTables(): Record<TableName, RowRecord[]> {
  return {
    movies: [],
    watchlist: [],
    movie_nights: [],
    ratings: [],
    watch_logs: [],
    profiles: [],
    push_subscriptions: [],
    notification_prefs: [],
  };
}

let memoryState: MockDbState | null = null;

function loadState(): MockDbState {
  if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<MockDbState>;
        return {
          users: Array.isArray(parsed.users) ? parsed.users : [],
          currentUserId: typeof parsed.currentUserId === "string" ? parsed.currentUserId : null,
          tables: { ...emptyTables(), ...(parsed.tables ?? {}) },
        };
      }
    } catch {
      // ignore storage errors
    }
  }
  if (!memoryState) {
    memoryState = { users: [], currentUserId: null, tables: emptyTables() };
  }
  return memoryState;
}

function saveState(state: MockDbState): void {
  memoryState = state;
  if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage errors
    }
  }
}

function makeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function makeInviteCode(): string {
  return Math.random().toString(36).replace(/[^a-z0-9]/gi, "").slice(0, 6).toUpperCase().padEnd(6, "A");
}

function toSupabaseUser(u: MockUserRecord): User {
  const now = new Date().toISOString();
  return {
    id: u.id,
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: u.user_metadata,
    aud: "authenticated",
    created_at: now,
    email: u.email,
  } as User;
}

function toSession(u: MockUserRecord): Session {
  const user = toSupabaseUser(u);
  return {
    access_token: `mock-token-${u.id}`,
    refresh_token: `mock-refresh-${u.id}`,
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: "bearer",
    user,
  } as Session;
}

type AuthListener = (event: AuthChangeEvent, session: Session | null) => void;
const authListeners = new Set<AuthListener>();

function emitAuth(event: AuthChangeEvent, session: Session | null) {
  for (const cb of authListeners) {
    try {
      cb(event, session);
    } catch {
      // ignore listener errors
    }
  }
}

type PostgrestErrorLike = { message: string; code?: string };
type QueryResult<T = unknown> = {
  data: T;
  error: PostgrestErrorLike | null;
  count?: number | null;
};

class MockQueryBuilder {
  private table: TableName;
  private mode: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private selectCols = "*";
  private selectCountExact = false;
  private selectHead = false;
  private payload: RowRecord | RowRecord[] | null = null;
  private upsertOnConflict: string | null = null;
  private filters: Array<(row: RowRecord) => boolean> = [];
  private orderBy: { col: string; ascending: boolean } | null = null;
  private limitCount: number | null = null;
  private expectSingle: "single" | "maybeSingle" | null = null;
  private returnRows = false;

  constructor(table: TableName) {
    this.table = table;
  }

  select(columns = "*", options?: { count?: "exact" | "planned" | "estimated"; head?: boolean }) {
    if (this.mode === "select") {
      this.selectCols = columns;
      this.selectCountExact = options?.count === "exact";
      this.selectHead = options?.head === true;
    } else {
      this.returnRows = true;
      this.selectCols = columns;
    }
    return this;
  }

  insert(values: RowRecord | RowRecord[]) {
    this.mode = "insert";
    this.payload = values;
    return this;
  }

  update(values: RowRecord) {
    this.mode = "update";
    this.payload = values;
    return this;
  }

  upsert(values: RowRecord | RowRecord[], options?: { onConflict?: string }) {
    this.mode = "upsert";
    this.payload = values;
    this.upsertOnConflict = options?.onConflict ?? null;
    return this;
  }

  delete() {
    this.mode = "delete";
    return this;
  }

  eq(col: string, val: unknown) {
    this.filters.push((r) => r[col] === val);
    return this;
  }

  neq(col: string, val: unknown) {
    this.filters.push((r) => r[col] !== val);
    return this;
  }

  in(col: string, vals: unknown[]) {
    const set = new Set(vals);
    this.filters.push((r) => set.has(r[col]));
    return this;
  }

  gte(col: string, val: unknown) {
    this.filters.push((r) => {
      const rv = r[col];
      if (typeof rv === "string" && typeof val === "string") return rv >= val;
      if (typeof rv === "number" && typeof val === "number") return rv >= val;
      return false;
    });
    return this;
  }

  order(col: string, options?: { ascending?: boolean }) {
    this.orderBy = { col, ascending: options?.ascending !== false };
    return this;
  }

  limit(n: number) {
    this.limitCount = n;
    return this;
  }

  single() {
    this.expectSingle = "single";
    return this.execute();
  }

  maybeSingle() {
    this.expectSingle = "maybeSingle";
    return this.execute();
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  private hydrateRow(state: MockDbState, row: RowRecord): RowRecord {
    const copy: RowRecord = { ...row };
    if (this.selectCols.includes("movies(")) {
      const movieId = row.movie_id;
      const movie = movieId ? state.tables.movies.find((m) => m.id === movieId) ?? null : null;
      copy.movies = movie ? { ...movie } : null;
    }
    return copy;
  }

  private finalizeRows(state: MockDbState, rows: RowRecord[]): QueryResult {
    const hydrated = rows.map((r) => this.hydrateRow(state, r));
    if (this.expectSingle === "single") {
      if (hydrated.length === 0) {
        return { data: null, error: { message: "Row not found", code: "PGRST116" } };
      }
      return { data: hydrated[0], error: null };
    }
    if (this.expectSingle === "maybeSingle") {
      return { data: hydrated[0] ?? null, error: null };
    }
    if (this.selectHead) {
      return { data: null, error: null, count: this.selectCountExact ? hydrated.length : null };
    }
    return {
      data: hydrated,
      error: null,
      ...(this.selectCountExact ? { count: hydrated.length } : {}),
    };
  }

  private async execute(): Promise<QueryResult> {
    const state = loadState();
    const tableRows = state.tables[this.table];
    const matches = (r: RowRecord) => this.filters.every((fn) => fn(r));

    if (this.mode === "select") {
      let out = tableRows.filter(matches);
      if (this.orderBy) {
        const { col, ascending } = this.orderBy;
        out = [...out].sort((a, b) => {
          const av = String(a[col] ?? "");
          const bv = String(b[col] ?? "");
          return ascending ? av.localeCompare(bv) : bv.localeCompare(av);
        });
      }
      if (this.limitCount !== null) {
        out = out.slice(0, this.limitCount);
      }
      return this.finalizeRows(state, out);
    }

    const now = new Date().toISOString();

    if (this.mode === "insert") {
      const items = Array.isArray(this.payload) ? this.payload : [this.payload ?? {}];
      const inserted: RowRecord[] = [];
      for (const item of items) {
        if (this.table === "watchlist" && tableRows.some((r) => r.movie_id === item.movie_id)) {
          return { data: null, error: { message: "Already in watchlist", code: "23505" } };
        }
        if (this.table === "movies" && tableRows.some((r) => r.tmdb_id === item.tmdb_id)) {
          return { data: null, error: { message: "Movie already exists", code: "23505" } };
        }
        const row: RowRecord = {
          id: item.id ?? makeId(),
          created_at: item.created_at ?? now,
          updated_at: item.updated_at ?? now,
          ...(this.table === "watchlist" ? { watched: false, priority: "watch_soon" } : {}),
          ...(this.table === "movie_nights" ? { completed: false } : {}),
          ...(this.table === "notification_prefs"
            ? {
                in_app_add: true,
                in_app_watched: true,
                in_app_night: true,
                push_add: true,
                push_watched: true,
                push_night: true,
              }
            : {}),
          ...item,
        };
        tableRows.push(row);
        inserted.push(row);
      }
      saveState(state);
      return this.returnRows ? this.finalizeRows(state, inserted) : { data: null, error: null };
    }

    if (this.mode === "update") {
      const patch = (this.payload ?? {}) as RowRecord;
      const updated: RowRecord[] = [];
      for (let i = 0; i < tableRows.length; i++) {
        if (matches(tableRows[i])) {
          tableRows[i] = { ...tableRows[i], ...patch, updated_at: now };
          updated.push(tableRows[i]);
        }
      }
      saveState(state);
      return this.returnRows ? this.finalizeRows(state, updated) : { data: null, error: null };
    }

    if (this.mode === "upsert") {
      const items = Array.isArray(this.payload) ? this.payload : [this.payload ?? {}];
      const conflictKey = this.upsertOnConflict ?? "id";
      const affected: RowRecord[] = [];
      for (const item of items) {
        const keyVal = item[conflictKey];
        const idx = keyVal !== undefined ? tableRows.findIndex((r) => r[conflictKey] === keyVal) : -1;
        if (idx >= 0) {
          tableRows[idx] = { ...tableRows[idx], ...item, updated_at: now };
          affected.push(tableRows[idx]);
        } else {
          const row: RowRecord = {
            id: item.id ?? makeId(),
            created_at: now,
            updated_at: now,
            ...item,
          };
          tableRows.push(row);
          affected.push(row);
        }
      }
      saveState(state);
      return this.returnRows ? this.finalizeRows(state, affected) : { data: null, error: null };
    }

    if (this.mode === "delete") {
      const kept: RowRecord[] = [];
      const removed: RowRecord[] = [];
      for (const r of tableRows) {
        if (matches(r)) removed.push(r);
        else kept.push(r);
      }
      state.tables[this.table] = kept;
      saveState(state);
      return this.returnRows ? this.finalizeRows(state, removed) : { data: null, error: null };
    }

    return { data: null, error: null };
  }
}

export function createMockSupabaseClient() {
  return {
    auth: {
      async getSession() {
        const state = loadState();
        const user = state.users.find((u) => u.id === state.currentUserId) ?? null;
        return { data: { session: user ? toSession(user) : null }, error: null };
      },
      async getUser() {
        const state = loadState();
        const user = state.users.find((u) => u.id === state.currentUserId) ?? null;
        return { data: { user: user ? toSupabaseUser(user) : null }, error: null };
      },
      async getClaims(token?: string) {
        const userId = token?.startsWith("mock-token-") ? token.replace("mock-token-", "") : loadState().currentUserId;
        if (!userId) return { data: null, error: new Error("Invalid token") };
        return { data: { claims: { sub: userId } }, error: null };
      },
      onAuthStateChange(cb: AuthListener) {
        authListeners.add(cb);
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                authListeners.delete(cb);
              },
            },
          },
        };
      },
      async signUp({
        email,
        password,
        options,
      }: {
        email: string;
        password: string;
        options?: { data?: Record<string, unknown> };
      }) {
        const state = loadState();
        const normalizedEmail = email.trim().toLowerCase();
        if (state.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
          return { data: { user: null, session: null }, error: new Error("Account already exists. Try signing in.") };
        }

        const existingCount = state.tables.profiles.length;
        const meta = options?.data ?? {};
        const displayName =
          (typeof meta.display_name === "string" && meta.display_name.trim()) ||
          normalizedEmail.split("@")[0];
        const providedCode = typeof meta.invite_code === "string" ? meta.invite_code.trim().toUpperCase() : "";

        if (existingCount >= 2) {
          return { data: { user: null, session: null }, error: new Error("This space is reserved for two people only.") };
        }
        if (existingCount === 1) {
          if (!providedCode) {
            return { data: { user: null, session: null }, error: new Error("An invite code is required to join this space.") };
          }
          const valid = state.tables.profiles.some((p) => p.invite_code === providedCode);
          if (!valid) {
            return { data: { user: null, session: null }, error: new Error("Invalid invite code.") };
          }
        }

        const newUser: MockUserRecord = {
          id: makeId(),
          email: normalizedEmail,
          password,
          user_metadata: { display_name: displayName },
        };
        const now = new Date().toISOString();
        state.users.push(newUser);
        state.currentUserId = newUser.id;
        state.tables.profiles.push({
          id: makeId(),
          user_id: newUser.id,
          display_name: displayName,
          avatar_url: null,
          accent_color: null,
          invite_code: existingCount === 0 ? makeInviteCode() : null,
          created_at: now,
          updated_at: now,
        });
        state.tables.notification_prefs.push({
          user_id: newUser.id,
          in_app_add: true,
          in_app_watched: true,
          in_app_night: true,
          push_add: true,
          push_watched: true,
          push_night: true,
          created_at: now,
          updated_at: now,
        });
        saveState(state);

        const session = toSession(newUser);
        emitAuth("SIGNED_IN", session);
        return { data: { user: session.user, session }, error: null };
      },
      async signInWithPassword({ email, password }: { email: string; password: string }) {
        const state = loadState();
        const normalizedEmail = email.trim().toLowerCase();
        const user = state.users.find((u) => u.email.toLowerCase() === normalizedEmail);
        if (!user || user.password !== password) {
          return {
            data: { user: null, session: null },
            error: new Error("Invalid email or password"),
          };
        }
        state.currentUserId = user.id;
        saveState(state);
        const session = toSession(user);
        emitAuth("SIGNED_IN", session);
        return { data: { user: session.user, session }, error: null };
      },
      async signOut() {
        const state = loadState();
        state.currentUserId = null;
        saveState(state);
        emitAuth("SIGNED_OUT", null);
        return { error: null };
      },
    },
    from(table: TableName) {
      return new MockQueryBuilder(table);
    },
    channel(_name: string) {
      const ch = {
        on() {
          return ch;
        },
        subscribe() {
          return ch;
        },
      };
      return ch;
    },
    removeChannel() {
      return Promise.resolve("ok");
    },
  };
}
