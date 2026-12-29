import { RuleRegistry } from '@civ-clone/core-rule/RuleRegistry';
import Unit from './Unit';
/** The first `WorkRate` answer for `unit` that is above 0 and finite, or `undefined` with none. */
export declare const answeredWorkRate: (
  unit: Unit,
  ruleRegistry: RuleRegistry
) => number | undefined;
/** How many turns' work `unit` does in one: its `WorkRate`, or 1. */
export declare const workRate: (
  unit: Unit,
  ruleRegistry: RuleRegistry
) => number;
export default workRate;
