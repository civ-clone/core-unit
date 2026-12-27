import {
  Attack,
  Defence,
  Firepower,
  Movement,
  Moves,
  Visibility,
} from './Yields';
import {
  Buildable,
  BuildableInstance,
} from '@civ-clone/core-city-build/Buildable';
import { RuleRegistry } from '@civ-clone/core-rule/RuleRegistry';
import { Tile, INeighbouringTiles } from '@civ-clone/core-world/Tile';
import Action from './Action';
import Busy from './Rules/Busy';
import City from '@civ-clone/core-city/City';
import { TraitType, UnitTrait } from './UnitTrait';
import Player from '@civ-clone/core-player/Player';
import Yield from '@civ-clone/core-yield/Yield';
import { IDataObject } from '@civ-clone/core-data-object/DataObject';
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
export declare class Unit extends Buildable implements IUnit {
  static readonly transient: string[];
  private _active;
  private _busy;
  private _city;
  /**
   * Only ever assigned, never initialised: a unit that has taken no damage has no such property at all, so it is not
   *  saved and adds nothing to a game whose units never take any. `declare` keeps it out of the compiled class
   *  whatever the field semantics. Read through `damage()`, which also covers a unit loaded from an older save.
   */
  private _damage?;
  private _destroyed;
  private _moves;
  /**
   * The unit's own name, which a plugin or the player gives it: a great person's, a ship's. Only ever assigned, never
   *  initialised, as `_damage` is: a unit with no name of its own has no such property and no `name` key, so it is
   *  saved and sent as it was before units could be named. Read through `name()`, which also covers a unit loaded from
   *  an older save.
   */
  private _name?;
  private _player;
  private _ruleRegistry;
  private _status;
  private _tile;
  private _waiting;
  constructor(
    city: ICity | null,
    player: Player,
    tile: Tile,
    ruleRegistry?: RuleRegistry
  );
  static build(city: City, ruleRegistry?: RuleRegistry): BuildableInstance;
  action(action: Action, ...args: any[]): void;
  /**
   * What the unit can do to `to` from `from`. `to` may be a direction: the
   * tile next to `from` that way. At an edge of a world that does not wrap
   * there may be no tile there, and so nothing to do.
   */
  actions(to?: INeighbouringTiles | Tile, from?: Tile): Action[];
  /**
   * `actions` for each direction from `from`. Every direction is there: one
   * with no tile in it, off an edge of a world that does not wrap, has no
   * actions.
   */
  actionsForNeighbours(from?: Tile): IActionsForNeighbours;
  activate(): void;
  active(): boolean;
  setActive(active?: boolean): void;
  applyVisibility(): void;
  attack(): Attack;
  busy(): IBusy;
  setBusy(rule?: IBusy): void;
  city(): ICity;
  /**
   * Hands the unit to `player`, homed in `city` or in none, as a bribed or defecting unit changes sides. It stays the
   * same unit, so its id and anything that refers to it stay valid; what else changes with it (what it loses, when it
   * can next move) is up to the `Transferred` rules. It loses any name of its own, which was its old owner's to give:
   * its new owner knows it by its kind's name until they name it, or a `Transferred` rule, which is given the name it
   * had, gives it back.
   */
  transfer(player: Player, city?: ICity | null): void;
  /**
   * Homes the unit in `city`, one of its owner's cities, or in none with `null`, so that no city supports it. A city of
   *  another player's is ignored.
   */
  setCity(city: ICity): void;
  /**
   * The damage this unit has taken, in `HitPoints`: 0 until a `CombatResolver` deals it some.
   */
  damage(): number;
  /**
   * Sets the damage this unit has taken. At 0 (or less) the unit is undamaged again and keeps no record of it. Damage
   *  that isn't a finite number (`NaN`, `Infinity`) is a `RangeError`: a unit that can't survive its damage is
   *  destroyed, not given more of it.
   */
  setDamage(damage: number): void;
  defence(): Defence;
  /**
   * Destroys the unit, by `player` or by no one. Asked again from inside its own destruction, it does nothing: losing a
   * player's last unit can defeat them, which destroys every unit they have, this one included, and its `Destroyed`
   * rules would run twice (civ-clone/web-renderer#2376).
   */
  destroy(player?: Player | null): void;
  destroyed(): boolean;
  setDestroyed(): void;
  firepower(): Firepower;
  /**
   * Whether this unit's type has `Trait`, as its game's `UnitTraits` rules declare. See `hasTrait`.
   */
  hasTrait(Trait: TraitType): boolean;
  /**
   * The hit points this unit has left and its maximum (its `HitPoints` yield), as `[remaining, maximum]`. Remaining is
   *  never below 0.
   */
  hitPoints(): [number, number];
  movement(): Movement;
  moves(): Moves;
  /**
   * The unit's own name, or `null` when it has none and is known by its kind's name ("Warrior").
   */
  name(): string | null;
  /**
   * Gives the unit a name of its own, or with `null` or an empty name takes it away again, so it goes back to being
   *  known by its kind's name. The name is kept as given: whoever names the unit decides what a name may be. A unit
   *  takes a `name` key the first time it's named, so the name is sent with it and saved with it from then on.
   */
  setName(name: string | null): void;
  player(): Player;
  status(): Action | null;
  setStatus(status: Action | null): void;
  tile(): Tile;
  setTile(tile: Tile): void;
  /**
   * This unit's type's traits that are a `Trait` (every `Carries`, say), or all of them. See `traitsOf`.
   */
  traits<T extends UnitTrait = UnitTrait>(Trait?: TraitType<T>): readonly T[];
  visibility(): Visibility;
  waiting(): boolean;
  setWaiting(waiting?: boolean): void;
  yield(...yields: Yield[]): Yield[];
}
export default Unit;
