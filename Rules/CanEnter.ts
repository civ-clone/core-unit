import {
  RuleRegistry,
  instance as ruleRegistryInstance,
} from '@civ-clone/core-rule/RuleRegistry';
import Criterion from '@civ-clone/core-rule/Criterion';
import Rule from '@civ-clone/core-rule/Rule';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '../Unit';

/**
 * Whether `unit` may enter `to`, stepping on from `from` (`[unit, to, from]`, as `Action` rules are given them). Every
 * one of these rules whose criteria match must answer `true`: one `false` keeps the unit out, and with none registered
 * any square may be entered. Only `to` is judged, so a unit already on a square it may not enter can still leave it.
 *
 * A ruleset doesn't need one. It's for a square no unit may stand on whatever the ruleset says, such as a natural wonder
 * an add-on puts on the map: `new CanEnter(new Criterion(onWonder), new Effect(() => false))`. Every action that puts a
 * unit on `to` asks it (`canEnterCriterion`), and so do path finders, for every square of a route.
 *
 * `false` keeps the unit out: the opposite of core-world-path's `Impassable`, where `true` does. Register `CanEnter`
 * itself, not a subclass: registering a subclass's rule doesn't clear the registry's cached list of `CanEnter` rules,
 * so once that list has been asked for, the subclass's rule would never be.
 */
export class CanEnter extends Rule<[Unit, Tile, Tile], boolean> {}

export default CanEnter;

/**
 * Whether every `CanEnter` rule whose criteria match lets `unit` enter `to` from `from`. `true` with none registered,
 * which costs one lookup of the registry's own cached list. `from` given as `undefined` is the unit's own square.
 */
export const canEnter = (
  unit: Unit,
  to: Tile,
  from: Tile = unit.tile(),
  ruleRegistry: RuleRegistry = ruleRegistryInstance
): boolean => {
  const rules = ruleRegistry.get(CanEnter);

  for (let index = 0; index < rules.length; index++) {
    const rule = rules[index];

    if (
      rule.validate(unit, to, from) &&
      rule.process(unit, to, from) === false
    ) {
      return false;
    }
  }

  return true;
};

/**
 * `canEnter` as a `Criterion`, for the criteria of an `Action` rule whose action puts the unit on `to`: a move, a
 * landing, boarding or leaving a transport, taking a city, a drop from the air. The rules are looked up each time it's
 * asked, not when it's made, so one registered later (by an add-on that loads after the ruleset) still counts.
 */
export const canEnterCriterion = (
  ruleRegistry: RuleRegistry = ruleRegistryInstance
): Criterion =>
  new Criterion((unit: Unit, to: Tile, from: Tile = unit.tile()): boolean =>
    canEnter(unit, to, from, ruleRegistry)
  );
