# ChromaForge Community Grimoire Tavern — Cloud Backend & Social Architecture Plan

ChromaForge already encodes 100% of custom Move Cards (`#move=...`), 4-Move Grimoires (`#grimoire=...`), and 3–5 Room DM Campaigns (`#campaign=...`) into compact, lossless Base64URL `fflate` tokens via `src/share/grimoire-codec.js`.  
Because tokens are tiny (~250–1,400 bytes), adding a **Community Grimoire Tavern** requires storing **zero binary assets** on the server—only compressed token strings, searchable metadata, upvotes, and Daily Seed run scores.

---

## 1. Recommended Cloud Stack

| Layer | Choice | Why It Fits ChromaForge |
| :--- | :--- | :--- |
| **Database & RLS** | **Supabase Postgres** *(or Neon Postgres + Upstash Redis)* | Row-Level Security (RLS), JSONB metadata indexing, free generous tier, native REST + `@supabase/supabase-js` SDK |
| **API Layer** | **Vercel Serverless Functions (`/api/tavern/*`)** | Co-located with the production Vite app on `chromaforge-rho.vercel.app`, supports rate limiting & payload decoding validation |
| **Rate Limiting & Hot Cache** | **Upstash Redis** (`@upstash/ratelimit`) | Prevents spam submissions / vote manipulation per IP and caches top-voted Grimoires & Daily Leaderboards |
| **Identity (Optional)** | **Anonymous Browser Fingerprint / Passkey + Optional Sign-In** | Players can browse and play instantly with zero signup friction, while publishing/upvoting uses an anonymous token or optional Supabase Auth |

---

## 2. Postgres Schema & Row-Level Security (RLS)

```sql
-- 1. Published Move Cards, Grimoires & DM Campaigns
create table public.tavern_entries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('move', 'grimoire', 'campaign')),
  title text not null check (char_length(title) between 2 and 60),
  author_name text not null default 'Anonymous Mage' check (char_length(author_name) <= 32),
  author_key text not null, -- hashed client token or auth.uid()
  token text not null check (char_length(token) <= 16384),
  tags text[] not null default '{}',
  element text not null default 'arcane',
  votes_count int not null default 0,
  plays_count int not null default 0,
  created_at timestamptz not null default now()
);

create index idx_tavern_kind_votes on public.tavern_entries (kind, votes_count desc, created_at desc);
create index idx_tavern_tags on public.tavern_entries using gin (tags);

-- 2. Deduplicated Upvotes
create table public.tavern_votes (
  entry_id uuid not null references public.tavern_entries(id) on delete cascade,
  voter_key text not null,
  created_at timestamptz not null default now(),
  primary key (entry_id, voter_key)
);

-- 3. Deterministic YYYYMMDD Daily Seeded Gauntlet Leaderboard
create table public.daily_leaderboard (
  id uuid primary key default gen_random_uuid(),
  daily_label text not null, -- e.g. '2026-11-30'
  daily_seed int not null,
  hero_name text not null,
  class_id text not null,
  floors_cleared int not null check (floors_cleared between 1 and 5),
  elapsed_ms int not null check (elapsed_ms >= 1000),
  highest_hit int not null default 0,
  score int not null,
  created_at timestamptz not null default now()
);

create index idx_daily_top on public.daily_leaderboard (daily_label, score desc, elapsed_ms asc);

-- RLS Policies (Public Read, API-Validated Writes via Service Role or Auth)
alter table public.tavern_entries enable row level security;
alter table public.tavern_votes enable row level security;
alter table public.daily_leaderboard enable row level security;

create policy "Public read tavern entries" on public.tavern_entries for select using (true);
create policy "Public read daily leaderboard" on public.daily_leaderboard for select using (true);
```

---

## 3. Serverless Validation & Anti-Cheat Pipeline (`/api/tavern`)

Every `POST /api/tavern` request executes strictly inside a Vercel Serverless Function before inserting into Postgres:
1. **Payload Size Guard:** Reject tokens `> 16 KB` (`413 Payload Too Large`).
2. **Canonical Schema Decoding:**
   - Call `decodeMoveToken`, `decodeBuildToken`, or `decodeCampaignToken` from `src/share/grimoire-codec.js` server-side!
   - Reject malformed/corrupted tokens (`400 Bad Request`).
   - Re-verify every `fxId` against `src/engine/catalog.js` and every 3D IK stance against `shortfall <= 3.5` (`src/engine/stances.js`) so hacked or out-of-bounds recipes cannot pollute the Tavern.
3. **Rate Limiting:** Upstash sliding window `5 publishes / hour` and `30 votes / 10 min` per IP hash.
4. **Atomic Vote Toggle:** `POST /api/tavern/[id]/vote` inserts into `tavern_votes` (`ON CONFLICT DO NOTHING`) and atomically increments `tavern_entries.votes_count`.

---

## 4. API Endpoints & Frontend Tavern UI Plan

### Planned Endpoints
- `GET /api/tavern?kind=all|move|grimoire|campaign&sort=top|new&tag=...` — Paginated catalog with instant search.
- `POST /api/tavern` — Publish directly from Move Forge, Grimoire Deck, or DM Campaign Studio (`Publish to Tavern`).
- `POST /api/tavern/[id]/vote` — One-tap upvote toggle.
- `POST /api/tavern/[id]/play` — Increments `plays_count` and opens the entry directly in **Ghost Duel**, **Move Forge**, or **DM Campaign Playtest**.
- `GET /api/daily-leaderboard?date=YYYY-MM-DD` & `POST /api/daily-leaderboard` — Submits verified run stats (`floors_cleared`, `elapsed_ms`, `highest_hit`) after finishing a Daily Seed Run.

### Planned UI Tab (`#view-tavern`)
- **Top Filter Bar:** `All | Moves | Grimoires | DM Campaigns`, Search input, Sort (`Most Upvoted | Newest | Most Played`).
- **Live Preview Cards:** Each Tavern entry mounts a **72×44 `SpellCardPreviewManager` mini-canvas** using its decoded `MoveRecipe` or boss signature move, plus one-click **Dueling (Ghost Duel)**, **Clone into Forge**, and **Play Campaign** buttons.
- **PWA Offline Resilience:** Keep `public/sw.js` caching the last fetched Tavern catalog in `caches` / `localStorage` so mobile players can still duel previously browsed builds offline.
