import { BotState, FIXED_DT, RewardConfig } from '../sim/types';

/**
 * Evaluates a bot's fitness using live-tunable reward/curriculum shaping weights.
 * Always returns >= 0.01 so fitness sharing & roulette selection stay numerically safe.
 */
export function evaluateBotFitness(bot: BotState, rewardConfig: RewardConfig): number {
  const survivalSeconds = bot.ticksAlive * FIXED_DT;

  const rawScore =
    survivalSeconds * rewardConfig.survivalWeight +
    bot.grazes * 0.85 * rewardConfig.grazeWeight +
    bot.centerScoreAccum * 0.55 * rewardConfig.centerWeight +
    bot.movementAccum * 0.45 * rewardConfig.movementWeight -
    bot.cornerPenaltyAccum * 0.8 * rewardConfig.cornerPenaltyWeight;

  // Mild superlinear survival emphasis ensures longer-lived dodgers outrank reckless grazers
  const survivalFloor = survivalSeconds * 0.25 * rewardConfig.survivalWeight;
  return Math.max(0.01, rawScore + survivalFloor);
}
