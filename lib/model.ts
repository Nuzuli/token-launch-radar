// The token radar's model: one sealed snapshot of the protocol universe in, one ranked board out.
//
// The board ranks protocols that record no token yet by the value a launch would carry if the
// protocol's record stayed as it is. The watchlist (TVL at or above the snapshot's floor, no token
// on record, not a wrapped or staked product of one that trades) is the floor: every watchlist slug
// is on the board. Below the floor the radar adds every further pre-token protocol that passes the
// same hygiene rule the watchlist itself uses, so the board is the whole clean pre-token universe
// the snapshot carries, not a hand-picked list. Protocols whose token already trades are never
// ranked: they are the yardsticks the model is built from, and the dashboard shows them apart.
//
// Implied value is peer-priced. A protocol that already trades gives the market's own answer to
// "what is a dollar of TVL worth in this category": its market cap over its TVL. The model takes
// the median of those ratios inside each category (each ratio winsorized to [0.02, 4] first, so one
// micro-cap outlier cannot bend a whole category), then shrinks that median toward the global
// median with a credibility weight, because a category with two trading peers says less than one
// with fifteen. The shrunk multiple prices the pre-token protocol's TVL, and three adjustments
// from the protocol's own record move it:
//
//   implied = tvl_usd x category_multiple
//           x (1 + clamp(change_7d, -40, 80) / 100 x 0.6)          momentum, from its 7d TVL change
//           x (0.85 + 0.30 x min(age_days, 1825) / 1825)           endurance, time run with no token
//           x (1 + 0.015 x min(chains - 1, 8))                     breadth, chains it already runs on
//
// No protocol name is ever special-cased and no figure is typed in per protocol: the same function
// scores every row from the snapshot's figures, so the same program ranks a future snapshot too.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, stated in the dashboard so a reader can re-run the arithmetic. */
export interface ModelConstants {
  winsor_floor: number;
  winsor_cap: number;
  shrink_k: number;
  multiple_floor: number;
  multiple_cap: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  endurance_floor: number;
  endurance_range: number;
  endurance_days: number;
  breadth_per_chain: number;
  breadth_cap: number;
}

export const MODEL: ModelConstants = {
  winsor_floor: 0.02,
  winsor_cap: 4,
  shrink_k: 4,
  multiple_floor: 0.03,
  multiple_cap: 2.5,
  growth_weight: 0.6,
  growth_floor: -40,
  growth_cap: 80,
  endurance_floor: 0.85,
  endurance_range: 0.3,
  endurance_days: 1825,
  breadth_per_chain: 0.015,
  breadth_cap: 8,
};

/** The model's version label: the dashboard names it and every row carries its inputs. */
export const MODEL_VERSION = 'peer-multiple-1';

/** How many live-token protocols the dashboard's yardstick table carries, by market cap. */
export const LIVE_ROWS = 24;

/** How many trading peers per category the dashboard names as a row's yardsticks. */
export const PEERS_PER_CATEGORY = 5;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** The valuation of one protocol: every input the dashboard shows and the board carries. */
export interface Valuation {
  multiple: number;
  category_peers: number;
  category_median: number;
  growth_multiplier: number;
  endurance_multiplier: number;
  breadth_multiplier: number;
  implied: number;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  tier: 'watchlist' | 'early';
  age_days: number | null;
  implied_value_usd: number;
  radar_score: number;
  model: {
    category_multiple: number;
    category_peers: number;
    category_median: number;
    global_median: number;
    growth_multiplier: number;
    endurance_multiplier: number;
    breadth_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one board row; its farm plan is derived in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  tier: 'watchlist' | 'early';
  multiple: number;
  category_peers: number;
  category_median: number;
  growth_multiplier: number;
  endurance_multiplier: number;
  breadth_multiplier: number;
  implied_value_usd: number;
  radar_score: number;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  ratio: number | null;
}

/** One category's peer evidence: how many trade, what the market pays per TVL dollar, what we use. */
export interface CategoryStat {
  category: string;
  peers: number;
  median: number;
  multiple: number;
  peers_named: { name: string; mcap_usd: number; tvl_usd: number; ratio: number }[];
}

/** Everything the dashboard needs: the board, the yardsticks, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  global_median: number;
  universe_size: number;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  set_aside_size: number;
  total_implied_usd: number;
  categories: CategoryStat[];
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories that are a wrapped, staked or bridged product of a token that already trades, or an exchange. */
const PRODUCT_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Names that mark a wrapped or staked product, or an exchange's own product line. */
const PRODUCT_NAME = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_NAME = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/**
 * The watchlist's own hygiene rule, applied to any protocol: pre-token, not a product of a token
 * that already trades, not a versioned pool of another protocol. The watchlist applies it above
 * the floor; the early radar applies it below the floor.
 */
export function isCleanPreToken(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && PRODUCT_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (PRODUCT_NAME.test(p.name)) return false;
  if (EXCHANGE_NAME.test(p.name)) return false;
  return true;
}

/** The median of a non-empty list of numbers. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** The peer evidence: every category's trading ratios, their medians, and the multiples in use. */
export function categoryStats(snapshot: Snapshot, model: ModelConstants = MODEL): { stats: Map<string, CategoryStat>; globalMedian: number } {
  const ratiosByCategory = new Map<string, { ratio: number; p: SnapshotProtocol }[]>();
  const allRatios: number[] = [];
  for (const p of snapshot.protocols) {
    if (isPreToken(p) || p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const ratio = clamp(p.mcap_usd / p.tvl_usd, model.winsor_floor, model.winsor_cap);
    allRatios.push(ratio);
    const key = p.category ?? 'Uncategorized';
    const list = ratiosByCategory.get(key) ?? [];
    list.push({ ratio, p });
    ratiosByCategory.set(key, list);
  }
  const globalMedian = allRatios.length > 0 ? median(allRatios) : 0.25;
  const stats = new Map<string, CategoryStat>();
  for (const [category, list] of ratiosByCategory) {
    const med = median(list.map((x) => x.ratio));
    const multiple = clamp((list.length * med + model.shrink_k * globalMedian) / (list.length + model.shrink_k), model.multiple_floor, model.multiple_cap);
    const named = [...list]
      .sort((a, b) => (b.p.mcap_usd ?? 0) - (a.p.mcap_usd ?? 0))
      .slice(0, PEERS_PER_CATEGORY)
      .map((x) => ({ name: x.p.name, mcap_usd: x.p.mcap_usd ?? 0, tvl_usd: x.p.tvl_usd, ratio: round4(x.ratio) }));
    stats.set(category, { category, peers: list.length, median: round4(med), multiple: round4(multiple), peers_named: named });
  }
  return { stats, globalMedian };
}

/** The multiple a category prices at: its shrunk peer median, or the global median when none trade. */
function multipleFor(category: string | null, stats: Map<string, CategoryStat>, globalMedian: number, model: ModelConstants): { multiple: number; peers: number; median: number } {
  const stat = category === null ? undefined : stats.get(category);
  if (stat !== undefined) return { multiple: stat.multiple, peers: stat.peers, median: stat.median };
  return { multiple: round4(clamp(globalMedian, model.multiple_floor, model.multiple_cap)), peers: 0, median: round4(globalMedian) };
}

/** One protocol's valuation: the peer multiple for its category, moved by its own record. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  stats: Map<string, CategoryStat>,
  globalMedian: number,
  model: ModelConstants = MODEL,
): Valuation & { age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const { multiple, peers, median: catMedian } = multipleFor(protocol.category, stats, globalMedian, model);
  const growthPct = protocol.change_7d === null ? 0 : clamp(protocol.change_7d, model.growth_floor, model.growth_cap);
  const growthMult = protocol.change_7d === null ? 1 : 1 + (growthPct / 100) * model.growth_weight;
  const enduranceMult = age === null ? 1 : model.endurance_floor + (Math.min(age, model.endurance_days) / model.endurance_days) * model.endurance_range;
  const breadthMult = 1 + model.breadth_per_chain * Math.min(Math.max(protocol.chains.length - 1, 0), model.breadth_cap);
  const implied = Math.max(1, Math.round(protocol.tvl_usd * multiple * growthMult * enduranceMult * breadthMult));
  return {
    multiple,
    category_peers: peers,
    category_median: catMedian,
    growth_multiplier: round4(growthMult),
    endurance_multiplier: round4(enduranceMult),
    breadth_multiplier: round4(breadthMult),
    implied,
    age,
  };
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/**
 * The protocols the board ranks: the whole watchlist, plus every clean pre-token protocol below
 * the floor, strongest implied value first, with ranks 1..n. The radar score blends a row's
 * implied-value percentile on the board (70%) with its seven-day momentum (30%), so a reader can
 * sort by heat as well as by size; the rank itself is always the implied value's order.
 */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const { stats, globalMedian } = categoryStats(snapshot, model);
  const watchlist = new Set(snapshot.watchlist);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isCleanPreToken(p)) chosen.set(p.slug, p);
  }
  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, stats, globalMedian, model);
    return { p, v };
  });
  scored.sort((a, b) => b.v.implied - a.v.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const n = scored.length;
  return scored.map((s, i) => {
    const percentile = n <= 1 ? 1 : 1 - i / (n - 1);
    const growthScore = s.p.change_7d === null ? 0.5 : (clamp(s.p.change_7d, model.growth_floor, model.growth_cap) - model.growth_floor) / (model.growth_cap - model.growth_floor);
    const radarScore = Math.round(100 * (0.7 * percentile + 0.3 * growthScore));
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token' as const,
      tier: watchlist.has(s.p.slug) ? ('watchlist' as const) : ('early' as const),
      age_days: s.v.age,
      implied_value_usd: s.v.implied,
      radar_score: radarScore,
      model: {
        category_multiple: s.v.multiple,
        category_peers: s.v.category_peers,
        category_median: s.v.category_median,
        global_median: round4(globalMedian),
        growth_multiplier: s.v.growth_multiplier,
        endurance_multiplier: s.v.endurance_multiplier,
        breadth_multiplier: s.v.breadth_multiplier,
        age_days: s.v.age,
      },
      farm_steps: farmSteps(s.p, s.v.age).map(stepText),
    };
  });
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The second chain a protocol names, when it runs on more than one. */
function secondChainOf(p: SnapshotProtocol): string | null {
  return p.chains.length > 1 ? p.chains[1]! : null;
}

/** What one transaction costs on a chain, in the plain tiers a farmer budgets by. */
function gasFor(chain: string): string {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return '$12-25 of gas on Ethereum';
  if (c === 'bitcoin') return '$2-6 of network fees on Bitcoin';
  if (c === 'solana') return 'under $0.50 of fees on Solana';
  if (['arbitrum', 'optimism', 'base', 'polygon', 'zksync era', 'linea', 'scroll', 'mantle', 'mode', 'blast'].includes(c)) return '$0.50-3 of gas on ' + chain;
  if (['binance', 'bsc'].includes(c)) return '$1-3 of gas on ' + chain;
  return '$2-6 of gas on ' + chain;
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 1_000_000_000) return 500;
  if (p.tvl_usd >= 250_000_000) return 250;
  if (p.tvl_usd >= 100_000_000) return 150;
  if (p.tvl_usd >= 25_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** A small deterministic pick from a slug, so shared steps do not read identically on every row. */
function pick(slug: string, options: string[]): string {
  let h = 0;
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  return options[h % options.length]!;
}

/** The category's core action, in the words a farmer can follow, with the protocol's own figures. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') && !c.includes('uncollateral')) return `Supply $${capital} of USDC or ETH as collateral in ${name} on ${chain}, then borrow no more than 25% of it back and repay within the week, so the wallet shows a full lend-borrow-repay cycle.`;
  if (c.includes('cdp')) return `Open a vault in ${name} on ${chain} with $${capital} of collateral and mint a small amount of its stablecoin against it, keeping the collateral ratio comfortably above the minimum.`;
  if (c.includes('dex')) return `Swap $${capital} between two liquid assets in ${name} on ${chain}, then park the proceeds in its deepest stable pool so the wallet holds a liquidity position, not just trades.`;
  if (c.includes('curator') || c.includes('risk')) return `Deposit $${capital} of USDC into a ${name} curated vault on ${chain} and keep the vault shares; the curator routes the funds into lending markets, and the shares are the position to hold.`;
  if (c.includes('allocator') || c.includes('collateral management')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares; check the vault's allocation page once so you know which markets the position rides on.`;
  if (c.includes('rwa')) return `Deposit $${capital} into ${name}'s tokenized real-world asset product on ${chain} and hold the yield-bearing shares; read its lockup and minimum terms first, because RWA positions often cannot exit early.`;
  if (c.includes('basis')) return `Deposit $${capital} of USDC into ${name}'s delta-neutral basis vault on ${chain} and keep the shares; the position earns the funding spread without a directional bet.`;
  if (c.includes('yield') && c.includes('aggregator')) return `Deposit $${capital} into the flagship ${name} vault on ${chain} and keep the shares; the aggregator moves the funds between farms, and the shares are what a snapshot counts.`;
  if (c.includes('yield') || c.includes('farm')) return `Deposit $${capital} into ${name}'s main yield vault on ${chain} and keep the position open; compounding vault shares are the balance a rewards snapshot reads.`;
  if (c.includes('restak')) return `Restake $${capital} of ETH or a liquid staking token through ${name} on ${chain} and keep the restaked position; note the withdrawal queue before you need the funds back.`;
  if (c.includes('staking pool')) return `Stake $${capital} of the chain's native asset in ${name} on ${chain} and keep the staking receipt in the wallet.`;
  if (c.includes('derivative') || c.includes('perpetual') || c.includes('options')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged trade, then close and reopen a similar trade each week so the account shows real, repeated use.`;
  if (c.includes('chain')) return `Bridge $${capital} to ${chain} and hold a working balance there, then use two of the network's native apps so the wallet reads as a resident, not a visitor.`;
  if (c.includes('payment')) return `Open a payment channel or balance of about $${capital} through ${name} and route two or three real small payments through it across separate weeks.`;
  if (c.includes('insurance')) return `Buy about $${capital} of cover from ${name} on ${chain} against a position you actually hold, and keep the policy to its term.`;
  if (c.includes('prediction')) return `Fund $${capital} on ${name} and take one small position in a liquid market, then settle it at resolution rather than selling out early.`;
  if (c.includes('index')) return `Buy $${capital} of a ${name} index product on ${chain} and hold it; index shares are a balance a snapshot can read.`;
  if (c.includes('privacy')) return `Deposit $${capital} into ${name}'s shielded pool on ${chain} and, a week later, withdraw part of it to a second wallet you control, so both sides of the pool know the address.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC from ${chain} to a second chain through ${name}, use the bridged funds in one app there, and bridge a smaller amount back the following week.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it in the wallet rather than swapping straight back out.`;
  if (c.includes('card')) return `Order the ${name} card if it is offered in your country, load about $${capital}, and make two or three ordinary purchases across separate weeks.`;
  if (c.includes('otc') || c.includes('marketplace')) return `Place one small completed trade of about $${capital} on ${name} and keep the settlement record in the wallet's history.`;
  if (c.includes('bitcoin') || c.includes('btc')) return `Deposit about $${capital} of BTC into ${name} on ${chain} and keep the position; BTC-denominated products count balances, not trade counts.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open, then interact with one more of its products (a second vault, a borrow or a vote) so the wallet shows depth, not a single touch.`;
}

/** The second move: a category's natural deepening step, or the same position on a second chain. */
function secondActionFor(p: SnapshotProtocol, capital: number): string {
  const c = (p.category ?? '').toLowerCase();
  const second = secondChainOf(p);
  if (c.includes('lend') && !c.includes('uncollateral')) return `In the second week, borrow a small amount against the same collateral and repay it before the week ends; two clean borrow-repay cycles read as a real user, not a drive-by deposit.`;
  if (c.includes('dex')) return `Add a second, smaller liquidity position (about $${Math.max(25, Math.round(capital / 2))}) in a different ${p.name} pool, so the wallet is active in more than one market.`;
  if (c.includes('curator') || c.includes('risk') || c.includes('allocator')) return `Split a second deposit of about $${Math.max(25, Math.round(capital / 2))} into a different ${p.name} vault with a different risk profile, and note both vault addresses in the farm log.`;
  if (second !== null) return `Repeat the core position on ${second}, ${p.name}'s second chain, with about $${Math.max(25, Math.round(capital / 2))}: multi-chain activity is the pattern points programs most often reward.`;
  return `Deepen the same position once, adding about $${Math.max(25, Math.round(capital / 2))} in the second week, rather than opening a second wallet: one wallet with growing depth beats two thin ones.`;
}

/** The momentum note a plan carries, from the protocol's own seven-day TVL change. */
function momentumNote(p: SnapshotProtocol): string {
  if (p.change_7d === null) return `DefiLlama reports no seven-day change for ${p.name}, so size the position steadily and re-check its TVL before adding more.`;
  if (p.change_7d >= 5) return `${p.name}'s TVL grew ${p.change_7d.toFixed(1)}% in the last seven days, so momentum is building: start this week rather than waiting for a dip that may not come.`;
  if (p.change_7d <= -10) return `${p.name}'s TVL fell ${Math.abs(p.change_7d).toFixed(1)}% in the last seven days: start with half the planned size and add the rest only if the TVL steadies next week.`;
  return `${p.name}'s TVL moved ${p.change_7d >= 0 ? '+' : ''}${p.change_7d.toFixed(1)}% in the last seven days, a steady tape: the standard position size applies.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived
 * from the protocol's own record (category, chains, TVL, age, seven-day change), never from a
 * hand-written list of names: the same generator writes every row's plan.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weeks = Math.max(4, Math.round(hold / 7));
  const opener = pick(p.slug, [
    `Set up a fresh wallet that holds only the funds you plan to farm with, and write its seed phrase on paper, offline.`,
    `Start from a clean wallet funded only with what this farm needs, and keep its seed phrase offline on paper.`,
    `Create a dedicated wallet for this farm, fund it from your main wallet, and store the seed phrase offline.`,
  ]);
  return [
    {
      text: opener,
      cost: gasFor(chain),
      time: '10 minutes',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital, plus ${gasFor(chain)}`,
      time: '20 minutes to set up',
    },
    {
      text: secondActionFor(p, capital),
      cost: `about $${Math.max(25, Math.round(capital / 2))} more capital, plus ${gasFor(chain)}`,
      time: '15 minutes in week two',
    },
    {
      text: `Keep a weekly rhythm for ${weeks} weeks: one qualifying action a week (a deposit, a swap, a borrow, a vote or a claim check) so the wallet is active in several snapshots, not one. ${momentumNote(p)}`,
      cost: 'about $2 of gas a week on a layer 2, $12-25 a week on Ethereum mainnet',
      time: `10 minutes a week for ${weeks} weeks`,
    },
    {
      text: `Once a week, open ${p.name}'s own points, rewards or governance page from inside its app and record your balance and rank in the farm log; follow announcements only from links the app itself publishes, never from a search result or a direct message.`,
      cost: 'nothing to check, and never pay anyone to claim or boost a balance',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days before unwinding. If ${p.name} announces a token or a points conversion, claim only from the protocol's own page, then withdraw in two steps a week apart so the exit does not erase the activity record.`,
      cost: `the $${capital} stays in the position until the hold ends`,
      time: `${hold} days minimum hold`,
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's yardstick table. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p))
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      ratio: p.mcap_usd !== null && p.tvl_usd > 0 ? round4(p.mcap_usd / p.tvl_usd) : null,
    }));
}

/** A board row's compact form for data.js; the page derives the same farm plan from these figures. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    tier: row.tier,
    multiple: row.model.category_multiple,
    category_peers: row.model.category_peers,
    category_median: row.model.category_median,
    growth_multiplier: row.model.growth_multiplier,
    endurance_multiplier: row.model.endurance_multiplier,
    breadth_multiplier: row.model.breadth_multiplier,
    implied_value_usd: row.implied_value_usd,
    radar_score: row.radar_score,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const { stats, globalMedian } = categoryStats(snapshot, model);
  const watchlist = new Set(snapshot.watchlist);
  const early = board.filter((r) => !watchlist.has(r.slug)).length;
  const liveCount = snapshot.protocols.filter((p) => !isPreToken(p)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    global_median: round4(globalMedian),
    universe_size: snapshot.protocols.length,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: liveCount,
    set_aside_size: snapshot.protocols.length - board.length - liveCount,
    total_implied_usd: board.reduce((sum, r) => sum + r.implied_value_usd, 0),
    categories: [...stats.values()].sort((a, b) => b.peers - a.peers || (a.category < b.category ? -1 : 1)),
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `the board holds ${board.length} rows, outside 100..4000`;
  const slugs = new Set(board.map((r) => r.slug));
  if (slugs.size !== board.length) return 'a slug appears on the board more than once';
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  for (const r of board) if (!known.has(r.slug)) return `${r.slug} is not one of the snapshot's protocols`;
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `${r.slug} has a farm step of ${t.length} characters`;
    }
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000) {
      return `${r.slug} has implied value ${r.implied_value_usd}`;
    }
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
