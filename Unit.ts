import {
  Attack,
  Defence,
  Firepower,
  HitPoints,
  Movement,
  Moves,
  Visibility,
} from './Yields';
import {
  Buildable,
  BuildableInstance,
  IBuildable,
} from '@civ-clone/core-city-build/Buildable';
import {
  RuleRegistry,
  instance as ruleRegistryInstance,
} from '@civ-clone/core-rule/RuleRegistry';
import { Tile, INeighbouringTiles } from '@civ-clone/core-world/Tile';
import Action from './Action';
import ActionRule from './Rules/Action';
import Activate from './Rules/Activate';
import Busy from './Rules/Busy';
import City from '@civ-clone/core-city/City';
import Created from './Rules/Created';
import Destroyed from './Rules/Destroyed';
import Transferred from './Rules/Transferred';
import { TraitType, UnitTrait } from './UnitTrait';
import { cancelDelayedBusy } from './delayedBusy';
import { hasTrait, traitsOf } from './traits';
import Player from '@civ-clone/core-player/Player';
import VisibilityRule from './Rules/Visibility';
import Yield from '@civ-clone/core-yield/Yield';
import YieldRule, { applicableYieldRules } from './Rules/Yield';
import { IDataObject } from '@civ-clone/core-data-object/DataObject';
import keysChanged from '@civ-clone/core-registry/keysChanged';

export type IActionsForNeighbours = {
  [key: string]: Action[];
};
type IBusy = Busy | null;
type ICity = City | null;

export interface IUnit extends IDataObject {
  action(action: Action, ...args: any[]): void;
  actions(to?: INeighbouringTiles | Tile, from?: Tile): Action[];
  actionsForNeighbours(from: Tile): IActionsForNeighbours;
  activate(): void;
  active(): boolean;
  setActive(active: boolean): void;
  applyVisibility(): void;
  attack(): Attack;
  busy(): IBusy;
  setBusy(rule?: IBusy): void;
  city(): ICity;
  damage(): number;
  setDamage(damage: number): void;
  defence(): Defence;
  destroy(player?: Player | null): void;
  destroyed(): boolean;
  setDestroyed(): void;
  firepower(): Firepower;
  hasTrait(Trait: TraitType): boolean;
  hitPoints(): [number, number];
  movement(): Movement;
  moves(): Moves;
  name(): string | null;
  setName(name: string | null): void;
  player(): Player;
  status(): Action | null;
  setStatus(status: Action | null): void;
  tile(): Tile;
  setTile(tile: Tile): void;
  traits<T extends UnitTrait = UnitTrait>(Trait?: TraitType<T>): readonly T[];
  transfer(player: Player, city?: ICity | null): void;
  visibility(): Visibility;
  waiting(): boolean;
  setWaiting(waiting?: boolean): void;
  yield(...yields: Yield[]): Yield[];
}

/**
 * The tile next to `from` in `direction`, or `null` when that is off an edge
 * of a world that does not wrap.
 *
 * `Tile#neighbour` answers that, from core-world 0.1.28. A tile from an older
 * copy has no such method, and its world wraps both ways, so its
 * `getNeighbour` always finds a tile.
 */
const neighbourOf = (
  from: Tile,
  direction: INeighbouringTiles
): Tile | null => {
  const { neighbour } = from as Tile & {
    neighbour?: (direction: INeighbouringTiles) => Tile | null;
  };

  return typeof neighbour === 'function'
    ? neighbour.call(from, direction)
    : from.getNeighbour(direction);
};

// The units whose `Destroyed` rules are running. Not kept on the unit, so it's neither saved nor sent.
const beingDestroyed = new WeakSet<Unit>();

export class Unit extends Buildable implements IUnit {
  static readonly transient = ['_ruleRegistry'];
  private _active: boolean = true;
  private _busy: IBusy = null;
  private _city: ICity;
  /**
   * Only ever assigned, never initialised: a unit that has taken no damage has no such property at all, so it is not
   *  saved and adds nothing to a game whose units never take any. `declare` keeps it out of the compiled class
   *  whatever the field semantics. Read through `damage()`, which also covers a unit loaded from an older save.
   */
  private declare _damage?: number;
  private _destroyed: boolean = false;
  private _moves: Moves = new Moves();
  /**
   * The unit's own name, which a plugin or the player gives it: a great person's, a ship's. Only ever assigned, never
   *  initialised, as `_damage` is: a unit with no name of its own has no such property and no `name` key, so it is
   *  saved and sent as it was before units could be named. Read through `name()`, which also covers a unit loaded from
   *  an older save.
   */
  private declare _name?: string;
  private _player: Player;
  private _ruleRegistry: RuleRegistry;
  private _status: Action | null = null;
  private _tile: Tile;
  private _waiting: boolean = false;

  constructor(
    city: ICity | null,
    player: Player,
    tile: Tile,
    ruleRegistry: RuleRegistry = ruleRegistryInstance
  ) {
    super();

    this._city = city;
    this._player = player;
    this._tile = tile;
    this._ruleRegistry = ruleRegistry;

    this.addKey(
      'actions',
      'actionsForNeighbours',
      'active',
      'attack',
      'busy',
      'city',
      'defence',
      'destroyed',
      'movement',
      'moves',
      'player',
      'status',
      'tile',
      'visibility',
      'waiting'
    );

    this._ruleRegistry.process(Created, this);
  }

  static build(
    city: City,
    ruleRegistry: RuleRegistry = ruleRegistryInstance
  ): BuildableInstance {
    return new this(
      city,
      city.player(),
      city.tile(),
      ruleRegistry
    ) as BuildableInstance;
  }

  action(action: Action, ...args: any[]): void {
    return action.perform(...args);
  }

  /**
   * What the unit can do to `to` from `from`. `to` may be a direction: the
   * tile next to `from` that way. At an edge of a world that does not wrap
   * there may be no tile there, and so nothing to do.
   */
  actions(
    to: INeighbouringTiles | Tile = this._tile,
    from: Tile = this._tile
  ): Action[] {
    if (typeof to === 'string') {
      const neighbour = neighbourOf(from, to);

      if (neighbour === null) {
        return [];
      }

      to = neighbour;
    }

    return this._ruleRegistry.process(ActionRule, this, to, from);
  }

  /**
   * `actions` for each direction from `from`. Every direction is there: one
   * with no tile in it, off an edge of a world that does not wrap, has no
   * actions.
   */
  actionsForNeighbours(from: Tile = this._tile): IActionsForNeighbours {
    return from
      .getNeighbouringDirections()
      .reduce(
        (
          object: IActionsForNeighbours,
          direction: INeighbouringTiles
        ): IActionsForNeighbours => {
          const neighbour = neighbourOf(from, direction);

          return {
            ...object,
            [direction]:
              neighbour === null
                ? []
                : this._ruleRegistry.process(ActionRule, this, neighbour, from),
          };
        },
        {}
      );
  }

  activate(): void {
    this._ruleRegistry.process(Activate, this);
  }

  active(): boolean {
    return this._active;
  }

  setActive(active: boolean = true): void {
    this._active = active;
  }

  applyVisibility(): void {
    this._tile
      .getSurroundingArea(this.visibility().value())
      .forEach((tile: Tile): void => {
        this._ruleRegistry.process(VisibilityRule, tile, this._player);
      });
  }

  attack(): Attack {
    const [unitYield] = this.yield(new Attack());

    return unitYield;
  }

  busy(): IBusy {
    return this._busy;
  }

  setBusy(rule: IBusy = null): void {
    if (this._busy && this._busy !== rule) {
      cancelDelayedBusy(this._busy, rule);
    }

    this._busy = rule;
  }

  city(): ICity {
    return this._city;
  }

  /**
   * Hands the unit to `player`, homed in `city` or in none, as a bribed or defecting unit changes sides. It stays the
   * same unit, so its id and anything that refers to it stay valid; what else changes with it (what it loses, when it
   * can next move) is up to the `Transferred` rules. It loses any name of its own, which was its old owner's to give:
   * its new owner knows it by its kind's name until they name it, or a `Transferred` rule, which is given the name it
   * had, gives it back.
   */
  transfer(player: Player, city: ICity | null = null): void {
    const previousPlayer = this._player,
      previousName = this.name();

    this._player = player;
    this.setName(null);
    // As `setCity` insists: a unit's home is one of its owner's cities, or none.
    this._city = (
      city !== null && city.player() === player ? city : null
    ) as ICity;

    // Before the rules, which may look the unit up by its new owner.
    keysChanged(this);

    this._ruleRegistry.process(
      Transferred,
      this,
      player,
      previousPlayer,
      previousName
    );
  }

  /**
   * Homes the unit in `city`, one of its owner's cities, or in none with `null`, so that no city supports it. A city of
   *  another player's is ignored.
   */
  setCity(city: ICity): void {
    if (city !== null && this.player() !== city.player()) {
      return;
    }

    this._city = city;

    keysChanged(this);
  }

  /**
   * The damage this unit has taken, in `HitPoints`: 0 until a `CombatResolver` deals it some.
   */
  damage(): number {
    return this._damage ?? 0;
  }

  /**
   * Sets the damage this unit has taken. At 0 (or less) the unit is undamaged again and keeps no record of it. Damage
   *  that isn't a finite number (`NaN`, `Infinity`) is a `RangeError`: a unit that can't survive its damage is
   *  destroyed, not given more of it.
   */
  setDamage(damage: number): void {
    if (!Number.isFinite(damage)) {
      throw new RangeError(`A unit's damage must be finite, not ${damage}.`);
    }

    if (damage > 0) {
      this._damage = damage;

      return;
    }

    delete this._damage;
  }

  defence(): Defence {
    const [unitYield] = this.yield(new Defence());

    return unitYield;
  }

  /**
   * Destroys the unit, by `player` or by no one. Asked again from inside its own destruction, it does nothing: losing a
   * player's last unit can defeat them, which destroys every unit they have, this one included, and its `Destroyed`
   * rules would run twice (civ-clone/web-renderer#2376).
   */
  destroy(player: Player | null = null): void {
    if (beingDestroyed.has(this)) {
      return;
    }

    beingDestroyed.add(this);

    try {
      this._ruleRegistry.process(Destroyed, this, player);
    } finally {
      beingDestroyed.delete(this);
    }
  }

  destroyed(): boolean {
    return this._destroyed;
  }

  setDestroyed(): void {
    this._destroyed = true;
  }

  firepower(): Firepower {
    const [unitYield] = this.yield(new Firepower());

    return unitYield;
  }

  /**
   * Whether this unit's type has `Trait`, as its game's `UnitTraits` rules declare. See `hasTrait`.
   */
  hasTrait(Trait: TraitType): boolean {
    return hasTrait(this, Trait, this._ruleRegistry);
  }

  /**
   * The hit points this unit has left and its maximum (its `HitPoints` yield), as `[remaining, maximum]`. Remaining is
   *  never below 0.
   */
  hitPoints(): [number, number] {
    const [maximum] = this.yield(new HitPoints());

    return [Math.max(0, maximum.value() - this.damage()), maximum.value()];
  }

  movement(): Movement {
    const [unitYield] = this.yield(new Movement());

    return unitYield;
  }

  moves(): Moves {
    return this._moves;
  }

  /**
   * The unit's own name, or `null` when it has none and is known by its kind's name ("Warrior").
   */
  name(): string | null {
    return this._name ?? null;
  }

  /**
   * Gives the unit a name of its own, or with `null` or an empty name takes it away again, so it goes back to being
   *  known by its kind's name. The name is kept as given: whoever names the unit decides what a name may be. A unit
   *  takes a `name` key the first time it's named, so the name is sent with it and saved with it from then on.
   */
  setName(name: string | null): void {
    if (name === null || name === '') {
      delete this._name;

      return;
    }

    this._name = name;

    if (!this.keys().includes('name')) {
      this.addKey('name');
    }
  }

  player(): Player {
    return this._player;
  }

  status(): Action | null {
    return this._status;
  }

  setStatus(status: Action | null): void {
    this._status = status;
  }

  tile(): Tile {
    return this._tile;
  }

  setTile(tile: Tile): void {
    this._tile = tile;

    keysChanged(this);
  }

  /**
   * This unit's type's traits that are a `Trait` (every `Carries`, say), or all of them. See `traitsOf`.
   */
  traits<T extends UnitTrait = UnitTrait>(
    Trait: TraitType<T> = UnitTrait as TraitType<T>
  ): readonly T[] {
    return traitsOf(this, Trait, this._ruleRegistry);
  }

  visibility(): Visibility {
    const [unitYield] = this.yield(new Visibility());

    return unitYield;
  }

  waiting(): boolean {
    return this._waiting;
  }

  setWaiting(waiting: boolean = true): void {
    this._waiting = waiting;
  }

  yield(...yields: Yield[]): Yield[] {
    const rules = this._ruleRegistry.get(YieldRule);

    yields.forEach((unitYield: Yield): void =>
      applicableYieldRules(rules, this, unitYield).forEach(
        (rule: YieldRule): any => rule.process(this, unitYield)
      )
    );

    return yields;
  }
}

export default Unit;
