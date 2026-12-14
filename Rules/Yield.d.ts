import Rule from '@civ-clone/core-rule/Rule';
import Unit from '../Unit';
import YieldValue from '@civ-clone/core-yield/Yield';
type BaseYieldArgs = [typeof Unit, YieldValue];
export declare class BaseYield extends Rule<BaseYieldArgs, void> {}
type YieldArgs = [Unit, YieldValue];
export declare class Yield extends Rule<YieldArgs, void> {}
export default Yield;
/**
 * The `Yield` rules among `rules` that apply to `unit` and `unitYield`, in order. This is
 *  `rules.filter((rule) => rule.validate(unit, unitYield))`, except that a rule `unitYield` made is matched by the two
 *  prototypes once, not by its criteria on every call (civ-clone/web-renderer#1123). A Civ2 game asks for units'
 *  attack and defence so often that walking one such rule per unit type on each call was a third of its time.
 *
 * `rules` is the registry's answer (`ruleRegistry.get(Yield)`), which leaves out a rule that's switched off and is a
 *  new list whenever one is switched. Given another list, a switched-off rule `unitYield` made may be answered too;
 *  `Rule#process` does nothing for it. The answer may be shared between calls: don't change it.
 */
export declare const applicableYieldRules: (
  rules: readonly Yield[],
  unit: Unit,
  unitYield: YieldValue
) => readonly Yield[];
export declare const unitYield: (
  UnitType: typeof Unit,
  attack?: number,
  defence?: number,
  movement?: number,
  visibility?: number
) => (Yield | BaseYield)[];
