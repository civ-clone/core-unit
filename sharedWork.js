"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.workWithHelp = exports.releaseWorkers = exports.workOn = exports.bringWork = exports.countsWork = exports.tileKey = exports.workSharing = void 0;
const SharedWork_1 = require("./Rules/SharedWork");
const SharedJob_1 = require("./Rules/SharedJob");
const workRate_1 = require("./workRate");
/** How `unit` shares the work of the job that puts it into `BusyRule`, or `null` if it doesn't. */
const workSharing = (unit, BusyRule, ruleRegistry) => {
    var _a;
    // Asked as every delayed action starts and ends, so it's quick to say no.
    if (ruleRegistry.get(SharedWork_1.default).length === 0 ||
        !ruleRegistry.process(SharedJob_1.default, BusyRule).includes(true)) {
        return null;
    }
    return ((_a = ruleRegistry
        .process(SharedWork_1.default, unit, BusyRule)
        .find((sharing) => sharing !== undefined)) !== null && _a !== void 0 ? _a : null);
};
exports.workSharing = workSharing;
/** `tile`, as a job's `at` has it. */
const tileKey = (tile) => `${tile.x()},${tile.y()}`;
exports.tileKey = tileKey;
/** Whether `effect` counts its worker's work, and isn't an effect from before work was shared, with only an `endTurn`. */
const countsWork = (effect) => effect.data().work !== undefined;
exports.countsWork = countsWork;
// The effect of the job `unit` is busy with: the latest it owes. Waking a unit leaves the effect it had owed.
const jobEffect = (unit, pendingEffects) => pendingEffects
    .getByTarget(unit)
    .filter((effect) => effect.data().endTurn !== undefined)
    .pop();
// The player's workers at the job on the tile, `unit` among them, in the order they were registered, which is the order
//  they work in as their player's turn starts.
const workersAt = (unit, BusyRule, sharing) => sharing.units
    .getByTile(unit.tile())
    .filter((other) => other.player() === unit.player() && other.busy() instanceof BusyRule);
const stateOf = (unit, { cost, endTurn, work, worked }, sharedCost, { ruleRegistry, turn }) => {
    const rate = (0, workRate_1.workRate)(unit, ruleRegistry);
    return work === undefined
        ? // From a save made before work was shared: what it has left says what it has done.
            {
                cost: sharedCost,
                rate,
                unit,
                work: Math.max(0, sharedCost - Math.max(0, Number(endTurn) - turn.value()) * rate),
                worked: true,
            }
        : {
            cost: Number(cost),
            rate,
            unit,
            work: Number(work),
            worked: Number(worked) >= turn.value(),
        };
};
// `state` works for a turn, with what it has of the others' work. Returns whether the job is done.
const workATurn = (state, states, sharing) => {
    takeOver(state, states, sharing);
    state.work += state.rate;
    state.worked = true;
    if (sharing && !sharing.keepsWork) {
        states.forEach((other) => {
            other.work = state.work;
        });
    }
    return state.work >= state.cost;
};
const takeOver = (state, states, sharing) => {
    if (!sharing) {
        return;
    }
    if (!sharing.keepsWork) {
        // Each has the job's work so far, all but one that has just come: the most any of them has, not the sum.
        const done = Math.max(...states.map(({ work }) => work));
        states.forEach((other) => {
            other.work = done;
        });
        return;
    }
    const others = states.filter((other) => other !== state), taken = sharing.takesFrom(state.unit, others.map(({ unit }) => unit));
    others
        .filter(({ unit }) => taken.includes(unit))
        .forEach((other) => {
        state.work += other.work;
        other.work = 0;
    });
};
// A job that would take longer than this isn't being done: nothing in any rule set comes near it.
const MOST_TURNS = 1000;
// How many turns from now the job is done, if everyone at it carries on, with `joining` working its first turn
//  `arrivesIn` turns from now. The states are copied.
const turnsUntilDone = (current, sharing, joining) => {
    const states = current.map((state) => ({
        ...state,
    }));
    for (let turns = 0; turns < MOST_TURNS; turns++) {
        if (states
            // This turn, only those that haven't worked yet: as their player's turn starts they work one after another.
            .filter(({ worked }) => turns > 0 || !worked)
            .some((state) => workATurn(state, states, sharing))) {
            return turns;
        }
        if (joining && turns === joining.arrivesIn) {
            const state = { ...joining.state };
            states.push(state);
            if (workATurn(state, states, sharing)) {
                return turns;
            }
        }
    }
    return MOST_TURNS;
};
/**
 * The work `unit` brings to a job it's just been given at `tile` (`handler`), and the turn it last worked for it, if it
 *  brings any: what it had done on the same job there, or on whatever it did last where it `keepsWork`. Its old effects
 *  that count work are forgotten either way, so it's only ever brought once.
 */
const bringWork = (unit, handler, tile, { keepsWork }, pendingEffects) => {
    const brought = { work: 0, worked: -Infinity };
    pendingEffects
        .getByTarget(unit)
        .filter(exports.countsWork)
        .forEach((effect) => {
        const { at, work, worked } = effect.data();
        if (keepsWork || (effect.handler() === handler && at === (0, exports.tileKey)(tile))) {
            brought.work += Number(work);
            brought.worked = Math.max(brought.worked, Number(worked));
        }
        pendingEffects.unregister(effect);
    });
    return brought;
};
exports.bringWork = bringWork;
/**
 * `unit`, busy with `BusyRule`, does its turn's work on the job `effect` is for, unless it has already worked this turn,
 *  and takes over what others at it have done as `sharing` says. Everyone's `endTurn` is worked out again. Returns
 *  whether the job is done: if so, `finishSharedJob` lets the others go.
 */
const workOn = (unit, BusyRule, effect, context) => {
    const { pendingEffects, ruleRegistry, turn } = context, sharing = (0, exports.workSharing)(unit, BusyRule, ruleRegistry), workers = sharing ? workersAt(unit, BusyRule, sharing) : [unit], cost = Number(effect.data().cost), effects = new Map(), states = workers.flatMap((worker) => {
        const owed = worker === unit ? effect : jobEffect(worker, pendingEffects);
        if (!owed) {
            return [];
        }
        effects.set(worker, owed);
        return [stateOf(worker, owed.data(), cost, context)];
    }), own = states.find((state) => state.unit === unit), today = turn.value();
    // It isn't among the workers on its tile: taken off the map with its rule still on it, say.
    if (!own) {
        return false;
    }
    if (own.worked) {
        // Woken and given the job again in a turn: it has done the turn's work.
        takeOver(own, states, sharing);
    }
    else {
        workATurn(own, states, sharing);
    }
    if (own.work >= own.cost) {
        return true;
    }
    const endTurn = String(today + turnsUntilDone(states, sharing));
    states.forEach((state) => {
        var _a;
        const owed = effects.get(state.unit), data = owed.data();
        owed.setData({
            ...data,
            endTurn,
            work: String(state.work),
            cost: String(state.cost),
            worked: state === own ? String(today) : (_a = data.worked) !== null && _a !== void 0 ? _a : String(today),
            at: (0, exports.tileKey)(state.unit.tile()),
        });
    });
    return false;
};
exports.workOn = workOn;
/**
 * Lets everyone but `unit` go from the job it has just finished, with nothing owed for it, so it's finished once. As
 *  their player's turn starts (`ready`) they are free to take orders. Otherwise they have worked this turn already, and
 *  are free from the next, as `unit` is.
 */
const releaseWorkers = (unit, BusyRule, ready, { pendingEffects, ruleRegistry }) => {
    const sharing = (0, exports.workSharing)(unit, BusyRule, ruleRegistry);
    if (!sharing) {
        return;
    }
    const own = jobEffect(unit, pendingEffects);
    workersAt(unit, BusyRule, sharing)
        .filter((worker) => worker !== unit)
        .forEach((worker) => {
        const owed = jobEffect(worker, pendingEffects);
        if (owed) {
            pendingEffects.unregister(owed);
        }
        worker.setBusy();
        worker.setActive(ready);
        if (!ready) {
            worker.moves().set(0);
        }
    });
    if (own && !sharing.keepsWork) {
        // The job's work is done with it: one that left it part-way has no start on the same job there another time.
        pendingEffects
            .getByHandler(own.handler())
            .filter((effect) => effect !== own &&
            (0, exports.countsWork)(effect) &&
            effect.data().at === (0, exports.tileKey)(unit.tile()) &&
            effect.target().player() === unit.player())
            .forEach((effect) => {
            const worker = effect.target();
            // One that wasn't among the workers above, being dead, say, isn't left busy with a job it no longer owes: a
            //  save of it couldn't be loaded.
            if (worker.busy() instanceof BusyRule &&
                jobEffect(worker, pendingEffects) === effect) {
                worker.setBusy();
            }
            pendingEffects.unregister(effect);
        });
    }
};
exports.releaseWorkers = releaseWorkers;
/**
 * How `helper`, arriving in `arrivesIn` turns, would speed up the job `worker` is at, or `null` if it couldn't: the
 *  worker isn't at a job, or the rules don't have the two share it (`SharedWork`).
 */
const workWithHelp = (worker, helper, arrivesIn, context) => {
    const busy = worker.busy(), effect = busy && jobEffect(worker, context.pendingEffects);
    if (!busy || !effect || worker.player() !== helper.player()) {
        return null;
    }
    const BusyRule = busy.constructor, sharing = (0, exports.workSharing)(helper, BusyRule, context.ruleRegistry), { cost } = effect.data();
    // An effect from a save made before work was shared doesn't say what its job needs.
    if (!sharing || cost === undefined) {
        return null;
    }
    const states = workersAt(worker, BusyRule, sharing)
        .filter((unit) => unit !== helper)
        .flatMap((unit) => {
        const owed = jobEffect(unit, context.pendingEffects);
        return owed ? [stateOf(unit, owed.data(), Number(cost), context)] : [];
    }), rate = (0, workRate_1.workRate)(worker, context.ruleRegistry);
    return {
        job: Math.max(1, Math.ceil(Number(cost) / rate)),
        alone: turnsUntilDone(states, sharing),
        helped: turnsUntilDone(states, sharing, {
            arrivesIn: Math.max(0, Math.ceil(arrivesIn)),
            state: {
                cost: Number(cost),
                rate: (0, workRate_1.workRate)(helper, context.ruleRegistry),
                unit: helper,
                work: 0,
                worked: false,
            },
        }),
    };
};
exports.workWithHelp = workWithHelp;
//# sourceMappingURL=sharedWork.js.map