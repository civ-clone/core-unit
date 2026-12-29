import { RuleRegistry } from '@civ-clone/core-rule/RuleRegistry';
import Unit from './Unit';
import WorkRate from './Rules/WorkRate';

/** The first `WorkRate` answer for `unit` that is above 0 and finite, or `undefined` with none. */
export const answeredWorkRate = (
  unit: Unit,
  ruleRegistry: RuleRegistry
): number | undefined => {
  const rate = ruleRegistry
    .process(WorkRate, unit)
    .find((answer: number | undefined): boolean => answer !== undefined);

  return rate !== undefined && rate > 0 && Number.isFinite(rate)
    ? rate
    : undefined;
};

/** How many turns' work `unit` does in one: its `WorkRate`, or 1. */
export const workRate = (unit: Unit, ruleRegistry: RuleRegistry): number =>
  answeredWorkRate(unit, ruleRegistry) ?? 1;

export default workRate;
