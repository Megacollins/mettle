/**
 * Every threshold in Mettle lives here. The Method page and the engine read the same
 * constants, so what we document is what we run.
 */
export const START_CASH = 100;
export const FEE = 0.001;
export const SLIPPAGE = 0.001;
export const DAY_MS = 86_400_000;

export const BEHAVIOUR = {
  /** Sold when the close was this far below the highest close of the last `panicLookback` days, counted from the first decision. */
  panicDrop: 0.2,
  panicLookback: 10,
  /** Bought when the close was this far above the close `chaseLookback` days earlier. */
  chaseRise: 0.3,
  chaseLookback: 7,
  /** Within `recoveryLookahead` days of a sale, the close was this far above the sale price. */
  recoveryRise: 0.2,
  recoveryLookahead: 14,
  /** Kept holding, without selling, through a peak-to-trough fall this deep. */
  heldDrop: 0.25,
  /** Overtrading: more than one trade per `daysPerTrade` days, with at least `minTrades`. */
  daysPerTrade: 7,
  minTrades: 6,
} as const;

export const SCORE = {
  calm: 40,
  /** Awarded for Calm when no fall of `BEHAVIOUR.panicDrop` ever tested the position. */
  calmUntested: 25,
  patience: 25,
  restraint: 20,
  sizing: 15,
  /** Trades allowed at full marks: one per this many days, never fewer than `freeTrades`. */
  daysPerFreeTrade: 15,
  freeTrades: 4,
} as const;

export const SCENARIO = {
  lead: 14,
  minLead: 3,
  minPractice: 21,
  maxPractice: 75,
  maxRecoveryPractice: 120,
  /** The longest a crash or rally may take from start to finish. */
  moveWindow: 45,
  minCrash: 0.2,
  minRally: 0.3,
  minRecoveryDrop: 0.2,
  /** A recovery counts once the close is back to this share of the old peak. */
  recoveredShare: 0.95,
  volatileDays: 60,
  recentDays: 90,
} as const;

export const FOMO = {
  week: 0.25,
  month: 0.5,
  newListingDays: 60,
} as const;
