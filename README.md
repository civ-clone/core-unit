# core-unit

Contains the core models relating to `Unit`s.

The primary model, `Unit`, stores related state objects (`Player`, `City`, `Tile`, `Yield`s, `Action`s) and 
convenience methods for accessing and modifying these.

A key component of a `Unit` is its ability to perform `Action`s. This package includes a `DelayedAction` class which can
easily wrap any `Action`s that take time to be carried out (`BuildIrrigation`, `Fortify`, etc.).

There's also a `UnitRegistry` which can be used to retrieve `Unit`s by `City`, `Player` or `Tile`.

Various base `Yield`s are included to represent the values of the `Unit`.

## Unit names

A `Unit` is known by its kind's name ("Warrior") until it's given one of its own: `unit.setName('Ada')`, by a plugin
(a great person, a ship) or by the player. `unit.name()` is that name, or `null` while it has none, and
`unit.setName(null)` (or an empty name) takes it away again. The name is kept as given, so whoever names the unit decides
what a name may be (its length, what it may contain). `setName` checks nothing, so a plugin or client that names units
keeps its names to a sensible length and free of control and invisible characters, as web-renderer's `RenameUnit` does.

A unit has no `_name` property and no `name` key until it's named, so an unnamed unit is saved and sent to clients as
it was before units could be named, and a unit from an older save is unnamed. Once named it keeps the key, so the name
is sent and saved with it, and stays with it when it changes kind. When it changes hands (`transfer`, as a bribed,
captured or defecting unit does) it loses its name, which was its old owner's to give, before the `Transferred` rules
run. They're given the name it had (or `null`), so a rule may give it back where it wasn't the old owner's to give, as a
great person's isn't, or name it for its new owner.

## Workers sharing a job

On its own, each unit on a `DelayedAction` does the whole of it. A rule set can have a player's workers on a tile put
their work on the same job together (`sharedWork.ts`, civ-clone/web-renderer#1059), with two rules:

- **`SharedJob`** says a job is one several workers can do together, by the `Busy` rule it puts them into. Terrain work
  is; sleeping, fortifying and pillaging, which are `DelayedAction`s too, aren't. A package that adds a job says so for
  its own, whatever the rule set, as it changes nothing by itself.
- **`SharedWork`** has the work shared, and how. The work is either the job's (`keepsWork: false`): whoever stays has all
  of it, so a job is never done later for having been helped. Or it's the worker's that holds it (`keepsWork: true`,
  as in Civilization II): `takesFrom` says whose work each takes over as it works, and what it holds goes with it to its
  next job. With none registered or switched on, nothing changes: jobs take the turns they
  took, and are saved as they were.

Each worker's work is counted in its `PendingEffect` (`work`, `cost`, `worked`, `at`), and `endTurn` is the turn the
job will be done as things stand, the same for everyone at it. It's worked out as each of them works, so it allows for one
that leaves or dies only from the next turn's work. Whoever brings the work to what the job needs
finishes it, once, and the others are let go in the same turn. A unit saved with only an `endTurn` finishes on it, or
shares what's left with a worker that joins it. `workSharing(unit, BusyRule, ruleRegistry)` says whether work is shared,
and `workWithHelp(worker, helper, arrivesIn, context)` what another worker would save.

## Unit traits

A `UnitTrait` is something a unit *type* can do or is, other than its domain: ignoring zones of control, founding
cities, carrying aircraft. The trait classes themselves live in their own `base-unit-trait-*` packages. A game declares
which of its unit classes have which traits with `UnitTraits` rules, so the same class can differ between games and a
`RuleSet` can switch a single trait:

```ts
ruleRegistry.register(
  ...unitTraits('civ1-unit:unit/trait', Diplomat, IgnoresZoneOfControl, NonCombatant),
  ...unitTraits('civ1-unit:unit/trait', Carrier, new Carries(Air))
);
```

Rules then ask `unit.hasTrait(NonCombatant)` (from the unit's own `RuleRegistry`), or, for a class such as a build
item, `hasTrait(Diplomat, NonCombatant, ruleRegistry)`. `traitsOf` returns the traits themselves, with their parameters,
`traitCriterion(Trait)` is a ready-made `Criterion`, and `unitAction` accepts trait classes alongside unit classes. The
answers are kept per class and registry until a `UnitTraits` rule is registered, removed or switched.

So a trait declaration must depend on the class alone: never on game state, which it isn't asked about again, and never
on traits (a declaration that asks about the class being resolved throws `UnitTraitCycleError`). Don't subclass
`UnitTraits`: registering a subclass's rule doesn't clear the registry's cache for `UnitTraits`. `traitsOf` lists every
declaration, so a trait declared on both a parent and a leaf class appears twice for the leaf.

`npm run bench` logs what a lookup costs against `instanceof`.

Traits belong to the class, so they are never saved and never sent to a client. A unit's own state (veteran, fortified)
stays a `UnitImprovement`.

When this package is included in your build of `civ-clone`, it will automatically provide the `AdditionalData` key
`units` for `City`, `Player` and `Tile`objects as a convenience method.

Includes the following `Rule`s:

- `Action` for controlling which `Action`s are available to the `Unit`.
- `Activate` triggers actions when a `Unit` is `Unit.activate`d.
- `Busy` for tracking if `DelayedAction`s are complete.
- `CanEnter` (`[unit, to, from]` → `boolean`) for keeping units off a square whatever the ruleset says (see "Squares no
  unit may enter" below).
- `CannotSupportUnit` triggered when a `City` cannot support a `Unit` for whatever reason.
- `CombatResolver` fights a battle (see "Combat" below).
- `Created` when `Unit`s are created.
- `Damaged` when a `Unit` survives a battle with damage.
- `Defeated`    "        "   defeated (and destroyed).
- `DefenderRank` scores the units on an attacked square to choose its defender.
- `Destroyed`   "        "   destroyed.
- `Moved`       "        "   moved.
- `MovementCost` which controls the cost of moving the `Unit`.
- `UnitTraits` declares which `UnitTrait`s a unit class has (see above).
- `ValidateMove` to confirm if the `Action` was successful or not.
- `Visibility` for applying the results of the `Unit`s `Visibility` `Yield` to the `PlayerWorld`.
- `WorkRate` for how fast a `Unit` gets through a `DelayedAction` (2 halves the turns, rounded up).
- `Yield` controls the various `Yield`s applicable for the `Unit` (`Attack`, `Defence`, `Firepower`, `HitPoints`,
  `Movement`, `Visibility`).
## Combat

None of these rules has to be registered: a game that registers none fights as before, with a single roll and
units that are either whole or destroyed.

- `HitPoints` and `Firepower` are `Yield`s like `Attack`. `unit.hitPoints()` is `[remaining, maximum]`, and
  `unit.damage()`/`unit.setDamage(n)` hold what the unit has taken (`setDamage` refuses a non-finite `n` with a
  `RangeError`). A unit only has a `_damage` property while it is
  damaged, so it isn't saved for an undamaged unit. It isn't one of the unit's keys either: send it to a client through
  `AdditionalData` if it should see it.
- `CombatResolver` (`[attacker, defender, attack, defence, power, randomNumberGenerator]` → `CombatResult`) decides a
  battle in place of the single roll. The attack applies the winner's damage, processes `Defeated` for the loser and
  `Damaged` for a winner that took damage.
- `DefenderRank` (`[attacker, candidate, attack, defence]` → a score) chooses the defender in place of the highest
  defence.
- `WorkRate` (`[unit]` → a rate) shortens a `DelayedAction` to `ceil(turns / rate)` turns.

Each of the three uses the first answer that isn't `undefined`. A rule declines through its `Criterion`, not by
returning `undefined`: every rule whose criteria match still runs, so only one should match (a second resolver would
fight the battle again). A resolver must name the attacker and defender as winner and loser and leave the winner alive
(damage below its `HitPoints`); `Attack` throws otherwise.

## Squares no unit may enter

`CanEnter` rules keep units off a square, for an add-on that needs a square no unit may stand on (a natural wonder,
say) without knowing which ruleset it's added to. Every `CanEnter` rule whose criteria match must answer `true`: a
single `false` keeps the unit out, and with none registered every square may be entered. Only the square entered is
judged, so a unit that is already on such a square can still leave it. Note that `false` keeps the unit out, the
opposite of core-world-path's `Impassable`, so keep the test in the `Criterion` and answer a constant `false`:

```ts
ruleRegistry.register(
  new CanEnter(
    new Criterion((unit: Unit, to: Tile): boolean => isWonderSquare(to)),
    new Effect((): boolean => false)
  )
);
```

`canEnter(unit, to, from, ruleRegistry)` asks them, and `canEnterCriterion(ruleRegistry)` is the same as a `Criterion`.
Every `Action` rule whose action puts the unit on `to` (a move, a landing, boarding or leaving a transport, taking a
city, a drop from the air) should include `canEnterCriterion`, and a path finder should ask `canEnter` of every square
of a route, its end included, so that no route is planned through such a square. The rules are looked up when asked,
not when the criterion is made, so a rule registered after the ruleset's still counts. Register `CanEnter` itself,
not a subclass: registering a subclass's rule doesn't clear the registry's cached list of `CanEnter` rules.

Units can still be put on such a square by other means: a ruleset creating them there, or a player's fixed start
square. To keep players from starting on one, see core-world-generator's `StartTileAllowed`.
