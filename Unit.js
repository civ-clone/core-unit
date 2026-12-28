"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Unit = void 0;
const Yields_1 = require("./Yields");
const Buildable_1 = require("@civ-clone/core-city-build/Buildable");
const RuleRegistry_1 = require("@civ-clone/core-rule/RuleRegistry");
const Action_1 = require("./Rules/Action");
const Activate_1 = require("./Rules/Activate");
const Created_1 = require("./Rules/Created");
const Destroyed_1 = require("./Rules/Destroyed");
const Transferred_1 = require("./Rules/Transferred");
const UnitTrait_1 = require("./UnitTrait");
const delayedBusy_1 = require("./delayedBusy");
const traits_1 = require("./traits");
const Visibility_1 = require("./Rules/Visibility");
const Yield_1 = require("./Rules/Yield");
const keysChanged_1 = require("@civ-clone/core-registry/keysChanged");
/**
 * The tile next to `from` in `direction`, or `null` when that is off an edge
 * of a world that does not wrap.
 *
 * `Tile#neighbour` answers that, from core-world 0.1.28. A tile from an older
 * copy has no such method, and its world wraps both ways, so its
 * `getNeighbour` always finds a tile.
 */
const neighbourOf = (from, direction) => {
    const { neighbour } = from;
    return typeof neighbour === 'function'
        ? neighbour.call(from, direction)
        : from.getNeighbour(direction);
};
// The units whose `Destroyed` rules are running. Not kept on the unit, so it's neither saved nor sent.
const beingDestroyed = new WeakSet();
class Unit extends Buildable_1.Buildable {
    constructor(city, player, tile, ruleRegistry = RuleRegistry_1.instance) {
        super();
        this._active = true;
        this._busy = null;
        this._destroyed = false;
        this._moves = new Yields_1.Moves();
        this._status = null;
        this._waiting = false;
        this._city = city;
        this._player = player;
        this._tile = tile;
        this._ruleRegistry = ruleRegistry;
        this.addKey('actions', 'actionsForNeighbours', 'active', 'attack', 'busy', 'city', 'defence', 'destroyed', 'movement', 'moves', 'player', 'status', 'tile', 'visibility', 'waiting');
        this._ruleRegistry.process(Created_1.default, this);
    }
    static build(city, ruleRegistry = RuleRegistry_1.instance) {
        return new this(city, city.player(), city.tile(), ruleRegistry);
    }
    action(action, ...args) {
        return action.perform(...args);
    }
    /**
     * What the unit can do to `to` from `from`. `to` may be a direction: the
     * tile next to `from` that way. At an edge of a world that does not wrap
     * there may be no tile there, and so nothing to do.
     */
    actions(to = this._tile, from = this._tile) {
        if (typeof to === 'string') {
            const neighbour = neighbourOf(from, to);
            if (neighbour === null) {
                return [];
            }
            to = neighbour;
        }
        return this._ruleRegistry.process(Action_1.default, this, to, from);
    }
    /**
     * `actions` for each direction from `from`. Every direction is there: one
     * with no tile in it, off an edge of a world that does not wrap, has no
     * actions.
     */
    actionsForNeighbours(from = this._tile) {
        return from
            .getNeighbouringDirections()
            .reduce((object, direction) => {
            const neighbour = neighbourOf(from, direction);
            return {
                ...object,
                [direction]: neighbour === null
                    ? []
                    : this._ruleRegistry.process(Action_1.default, this, neighbour, from),
            };
        }, {});
    }
    activate() {
        this._ruleRegistry.process(Activate_1.default, this);
    }
    active() {
        return this._active;
    }
    setActive(active = true) {
        this._active = active;
    }
    applyVisibility() {
        this._tile
            .getSurroundingArea(this.visibility().value())
            .forEach((tile) => {
            this._ruleRegistry.process(Visibility_1.default, tile, this._player);
        });
    }
    attack() {
        const [unitYield] = this.yield(new Yields_1.Attack());
        return unitYield;
    }
    busy() {
        return this._busy;
    }
    setBusy(rule = null) {
        if (this._busy && this._busy !== rule) {
            (0, delayedBusy_1.cancelDelayedBusy)(this._busy, rule);
        }
        this._busy = rule;
    }
    city() {
        return this._city;
    }
    /**
     * Hands the unit to `player`, homed in `city` or in none, as a bribed or defecting unit changes sides. It stays the
     * same unit, so its id and anything that refers to it stay valid; what else changes with it (what it loses, when it
     * can next move) is up to the `Transferred` rules. It loses any name of its own, which was its old owner's to give:
     * its new owner knows it by its kind's name until they name it, or a `Transferred` rule, which is given the name it
     * had, gives it back.
     */
    transfer(player, city = null) {
        const previousPlayer = this._player, previousName = this.name();
        this._player = player;
        this.setName(null);
        // As `setCity` insists: a unit's home is one of its owner's cities, or none.
        this._city = (city !== null && city.player() === player ? city : null);
        // Before the rules, which may look the unit up by its new owner.
        (0, keysChanged_1.default)(this);
        this._ruleRegistry.process(Transferred_1.default, this, player, previousPlayer, previousName);
    }
    /**
     * Homes the unit in `city`, one of its owner's cities, or in none with `null`, so that no city supports it. A city of
     *  another player's is ignored.
     */
    setCity(city) {
        if (city !== null && this.player() !== city.player()) {
            return;
        }
        this._city = city;
        (0, keysChanged_1.default)(this);
    }
    /**
     * The damage this unit has taken, in `HitPoints`: 0 until a `CombatResolver` deals it some.
     */
    damage() {
        var _a;
        return (_a = this._damage) !== null && _a !== void 0 ? _a : 0;
    }
    /**
     * Sets the damage this unit has taken. At 0 (or less) the unit is undamaged again and keeps no record of it. Damage
     *  that isn't a finite number (`NaN`, `Infinity`) is a `RangeError`: a unit that can't survive its damage is
     *  destroyed, not given more of it.
     */
    setDamage(damage) {
        if (!Number.isFinite(damage)) {
            throw new RangeError(`A unit's damage must be finite, not ${damage}.`);
        }
        if (damage > 0) {
            this._damage = damage;
            return;
        }
        delete this._damage;
    }
    defence() {
        const [unitYield] = this.yield(new Yields_1.Defence());
        return unitYield;
    }
    /**
     * Destroys the unit, by `player` or by no one. Asked again from inside its own destruction, it does nothing: losing a
     * player's last unit can defeat them, which destroys every unit they have, this one included, and its `Destroyed`
     * rules would run twice (civ-clone/web-renderer#2376).
     */
    destroy(player = null) {
        if (beingDestroyed.has(this)) {
            return;
        }
        beingDestroyed.add(this);
        try {
            this._ruleRegistry.process(Destroyed_1.default, this, player);
        }
        finally {
            beingDestroyed.delete(this);
        }
    }
    destroyed() {
        return this._destroyed;
    }
    setDestroyed() {
        this._destroyed = true;
    }
    firepower() {
        const [unitYield] = this.yield(new Yields_1.Firepower());
        return unitYield;
    }
    /**
     * Whether this unit's type has `Trait`, as its game's `UnitTraits` rules declare. See `hasTrait`.
     */
    hasTrait(Trait) {
        return (0, traits_1.hasTrait)(this, Trait, this._ruleRegistry);
    }
    /**
     * The hit points this unit has left and its maximum (its `HitPoints` yield), as `[remaining, maximum]`. Remaining is
     *  never below 0.
     */
    hitPoints() {
        const [maximum] = this.yield(new Yields_1.HitPoints());
        return [Math.max(0, maximum.value() - this.damage()), maximum.value()];
    }
    movement() {
        const [unitYield] = this.yield(new Yields_1.Movement());
        return unitYield;
    }
    moves() {
        return this._moves;
    }
    /**
     * The unit's own name, or `null` when it has none and is known by its kind's name ("Warrior").
     */
    name() {
        var _a;
        return (_a = this._name) !== null && _a !== void 0 ? _a : null;
    }
    /**
     * Gives the unit a name of its own, or with `null` or an empty name takes it away again, so it goes back to being
     *  known by its kind's name. The name is kept as given: whoever names the unit decides what a name may be. A unit
     *  takes a `name` key the first time it's named, so the name is sent with it and saved with it from then on.
     */
    setName(name) {
        if (name === null || name === '') {
            delete this._name;
            return;
        }
        this._name = name;
        if (!this.keys().includes('name')) {
            this.addKey('name');
        }
    }
    player() {
        return this._player;
    }
    status() {
        return this._status;
    }
    setStatus(status) {
        this._status = status;
    }
    tile() {
        return this._tile;
    }
    setTile(tile) {
        this._tile = tile;
        (0, keysChanged_1.default)(this);
    }
    /**
     * This unit's type's traits that are a `Trait` (every `Carries`, say), or all of them. See `traitsOf`.
     */
    traits(Trait = UnitTrait_1.UnitTrait) {
        return (0, traits_1.traitsOf)(this, Trait, this._ruleRegistry);
    }
    visibility() {
        const [unitYield] = this.yield(new Yields_1.Visibility());
        return unitYield;
    }
    waiting() {
        return this._waiting;
    }
    setWaiting(waiting = true) {
        this._waiting = waiting;
    }
    yield(...yields) {
        const rules = this._ruleRegistry.get(Yield_1.default);
        yields.forEach((unitYield) => (0, Yield_1.applicableYieldRules)(rules, this, unitYield).forEach((rule) => rule.process(this, unitYield)));
        return yields;
    }
}
exports.Unit = Unit;
Unit.transient = ['_ruleRegistry'];
exports.default = Unit;
//# sourceMappingURL=Unit.js.map