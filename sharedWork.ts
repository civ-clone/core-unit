import {
  PendingEffect,
  PendingEffectRegistry,
} from '@civ-clone/core-pending-effect';
import SharedWork, { WorkSharing } from './Rules/SharedWork';
import Busy from './Rules/Busy';
import { RuleRegistry } from '@civ-clone/core-rule/RuleRegistry';
import SharedJob from './Rules/SharedJob';
import Tile from '@civ-clone/core-world/Tile';
import { Turn } from '@civ-clone/core-turn-based-game/Turn';
import Unit from './Unit';
import { workRate } from './workRate';

// A job several workers do together (civ-clone/web-renderer#1059), where a `SharedWork` rule says they may.
//
// Each worker's `PendingEffect` for the job counts the work it holds, beside the `endTurn` every delayed action has:
//
// - `work`: the turns' work done so far: the job's, the same for everyone at it, or the part this worker holds, its own
//   and what it has taken over from others (`WorkSharing#keepsWork`);
// - `cost`: the work the job needs;
// - `worked`: the last turn it worked, so that a turn's work is done once;
// - `at`: the tile it's for.
//
// `endTurn` is the turn the job will be done if nothing changes, and is worked out again for everyone at the job each
//  time one of them works, so one that leaves or dies shows in it from the next turn's work. A worker that is woken keeps its effect, as any delayed action's unit does, and the work in it
//  is picked up when it next takes a job (`WorkSharing#keepsWork`).

/** The registries and the turn a job is worked in. */
export interface WorkContext {
  pendingEffects: PendingEffectRegistry;
  ruleRegistry: RuleRegistry;
  turn: Turn;
}

/** How `unit` shares the work of the job that puts it into `BusyRule`, or `null` if it doesn't. */
export const workSharing = (
  unit: Unit,
  BusyRule: typeof Busy,
  ruleRegistry: RuleRegistry
): WorkSharing | null => {
  // Asked as every delayed action starts and ends, so it's quick to say no.
  if (
    ruleRegistry.get(SharedWork).length === 0 ||
    !ruleRegistry.process(SharedJob, BusyRule).includes(true)
  ) {
    return null;
  }

  return (
    ruleRegistry
      .process(SharedWork, unit, BusyRule)
      .find(
        (sharing: WorkSharing | undefined): boolean => sharing !== undefined
      ) ?? null
  );
};

/** `tile`, as a job's `at` has it. */
export const tileKey = (tile: Tile): string => `${tile.x()},${tile.y()}`;

/** Whether `effect` counts its worker's work, and isn't an effect from before work was shared, with only an `endTurn`. */
export const countsWork = (effect: PendingEffect): boolean =>
  effect.data().work !== undefined;

// The effect of the job `unit` is busy with: the latest it owes. Waking a unit leaves the effect it had owed.
const jobEffect = (
  unit: Unit,
  pendingEffects: PendingEffectRegistry
): PendingEffect | undefined =>
  pendingEffects
    .getByTarget(unit)
    .filter(
      (effect: PendingEffect): boolean => effect.data().endTurn !== undefined
    )
    .pop();

// The player's workers at the job on the tile, `unit` among them, in the order they were registered, which is the order
//  they work in as their player's turn starts.
const workersAt = (
  unit: Unit,
  BusyRule: typeof Busy,
  sharing: WorkSharing
): Unit[] =>
  sharing.units
    .getByTile(unit.tile())
    .filter(
      (other: Unit): boolean =>
        other.player() === unit.player() && other.busy() instanceof BusyRule
    );

// A worker's part in a job: what it has done, what it does in a turn, and what it needs.
interface WorkerState {
  cost: number;
  rate: number;
  unit: Unit;
  work: number;
  // Whether it has done this turn's work.
  worked: boolean;
}

const stateOf = (
  unit: Unit,
  { cost, endTurn, work, worked }: { [key: string]: string },
  sharedCost: number,
  { ruleRegistry, turn }: WorkContext
): WorkerState => {
  const rate = workRate(unit, ruleRegistry);

  return work === undefined
    ? // From a save made before work was shared: what it has left says what it has done.
      {
        cost: sharedCost,
        rate,
        unit,
        work: Math.max(
          0,
          sharedCost - Math.max(0, Number(endTurn) - turn.value()) * rate
        ),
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
const workATurn = (
  state: WorkerState,
  states: WorkerState[],
  sharing: WorkSharing | null
): boolean => {
  takeOver(state, states, sharing);

  state.work += state.rate;
  state.worked = true;

  if (sharing && !sharing.keepsWork) {
    states.forEach((other: WorkerState): void => {
      other.work = state.work;
    });
  }

  return state.work >= state.cost;
};

const takeOver = (
  state: WorkerState,
  states: WorkerState[],
  sharing: WorkSharing | null
): void => {
  if (!sharing) {
    return;
  }

  if (!sharing.keepsWork) {
    // Each has the job's work so far, all but one that has just come: the most any of them has, not the sum.
    const done = Math.max(...states.map(({ work }: WorkerState) => work));

    states.forEach((other: WorkerState): void => {
      other.work = done;
    });

    return;
  }

  const others = states.filter(
      (other: WorkerState): boolean => other !== state
    ),
    taken = sharing.takesFrom(
      state.unit,
      others.map(({ unit }: WorkerState): Unit => unit)
    );

  others
    .filter(({ unit }: WorkerState): boolean => taken.includes(unit))
    .forEach((other: WorkerState): void => {
      state.work += other.work;
      other.work = 0;
    });
};

// A job that would take longer than this isn't being done: nothing in any rule set comes near it.
const MOST_TURNS = 1000;

// How many turns from now the job is done, if everyone at it carries on, with `joining` working its first turn
//  `arrivesIn` turns from now. The states are copied.
const turnsUntilDone = (
  current: WorkerState[],
  sharing: WorkSharing | null,
  joining?: { arrivesIn: number; state: WorkerState }
): number => {
  const states = current.map(
    (state: WorkerState): WorkerState => ({
      ...state,
    })
  );

  for (let turns = 0; turns < MOST_TURNS; turns++) {
    if (
      states
        // This turn, only those that haven't worked yet: as their player's turn starts they work one after another.
        .filter(({ worked }: WorkerState): boolean => turns > 0 || !worked)
        .some((state: WorkerState): boolean =>
          workATurn(state, states, sharing)
        )
    ) {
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
export const bringWork = (
  unit: Unit,
  handler: string,
  tile: Tile,
  { keepsWork }: WorkSharing,
  pendingEffects: PendingEffectRegistry
): { work: number; worked: number } => {
  const brought = { work: 0, worked: -Infinity };

  pendingEffects
    .getByTarget(unit)
    .filter(countsWork)
    .forEach((effect: PendingEffect): void => {
      const { at, work, worked } = effect.data();

      if (keepsWork || (effect.handler() === handler && at === tileKey(tile))) {
        brought.work += Number(work);
        brought.worked = Math.max(brought.worked, Number(worked));
      }

      pendingEffects.unregister(effect);
    });

  return brought;
};

/**
 * `unit`, busy with `BusyRule`, does its turn's work on the job `effect` is for, unless it has already worked this turn,
 *  and takes over what others at it have done as `sharing` says. Everyone's `endTurn` is worked out again. Returns
 *  whether the job is done: if so, `finishSharedJob` lets the others go.
 */
export const workOn = (
  unit: Unit,
  BusyRule: typeof Busy,
  effect: PendingEffect,
  context: WorkContext
): boolean => {
  const { pendingEffects, ruleRegistry, turn } = context,
    sharing = workSharing(unit, BusyRule, ruleRegistry),
    workers = sharing ? workersAt(unit, BusyRule, sharing) : [unit],
    cost = Number(effect.data().cost),
    effects = new Map<Unit, PendingEffect>(),
    states = workers.flatMap((worker: Unit): WorkerState[] => {
      const owed = worker === unit ? effect : jobEffect(worker, pendingEffects);

      if (!owed) {
        return [];
      }

      effects.set(worker, owed);

      return [stateOf(worker, owed.data(), cost, context)];
    }),
    own = states.find((state: WorkerState): boolean => state.unit === unit),
    today = turn.value();

  // It isn't among the workers on its tile: taken off the map with its rule still on it, say.
  if (!own) {
    return false;
  }

  if (own.worked) {
    // Woken and given the job again in a turn: it has done the turn's work.
    takeOver(own, states, sharing);
  } else {
    workATurn(own, states, sharing);
  }

  if (own.work >= own.cost) {
    return true;
  }

  const endTurn = String(today + turnsUntilDone(states, sharing));

  states.forEach((state: WorkerState): void => {
    const owed = effects.get(state.unit)!,
      data = owed.data();

    owed.setData({
      ...data,
      endTurn,
      work: String(state.work),
      cost: String(state.cost),
      worked: state === own ? String(today) : data.worked ?? String(today),
      at: tileKey(state.unit.tile()),
    });
  });

  return false;
};

/**
 * Lets everyone but `unit` go from the job it has just finished, with nothing owed for it, so it's finished once. As
 *  their player's turn starts (`ready`) they are free to take orders. Otherwise they have worked this turn already, and
 *  are free from the next, as `unit` is.
 */
export const releaseWorkers = (
  unit: Unit,
  BusyRule: typeof Busy,
  ready: boolean,
  { pendingEffects, ruleRegistry }: WorkContext
): void => {
  const sharing = workSharing(unit, BusyRule, ruleRegistry);

  if (!sharing) {
    return;
  }

  const own = jobEffect(unit, pendingEffects);

  workersAt(unit, BusyRule, sharing)
    .filter((worker: Unit): boolean => worker !== unit)
    .forEach((worker: Unit): void => {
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
      .filter(
        (effect: PendingEffect): boolean =>
          effect !== own &&
          countsWork(effect) &&
          effect.data().at === tileKey(unit.tile()) &&
          (effect.target() as Unit).player() === unit.player()
      )
      .forEach((effect: PendingEffect): void => {
        const worker = effect.target() as Unit;

        // One that wasn't among the workers above, being dead, say, isn't left busy with a job it no longer owes: a
        //  save of it couldn't be loaded.
        if (
          worker.busy() instanceof BusyRule &&
          jobEffect(worker, pendingEffects) === effect
        ) {
          worker.setBusy();
        }

        pendingEffects.unregister(effect);
      });
  }
};

/** What another worker would do for a job, as `workWithHelp` says it. */
export interface HelpedWork {
  /** The turns the whole job takes the worker that is at it, alone. */
  job: number;
  /** The turns until it's done as things stand. */
  alone: number;
  /** The turns until it's done if the helper joins. */
  helped: number;
}

/**
 * How `helper`, arriving in `arrivesIn` turns, would speed up the job `worker` is at, or `null` if it couldn't: the
 *  worker isn't at a job, or the rules don't have the two share it (`SharedWork`).
 */
export const workWithHelp = (
  worker: Unit,
  helper: Unit,
  arrivesIn: number,
  context: WorkContext
): HelpedWork | null => {
  const busy = worker.busy(),
    effect = busy && jobEffect(worker, context.pendingEffects);

  if (!busy || !effect || worker.player() !== helper.player()) {
    return null;
  }

  const BusyRule = busy.constructor as typeof Busy,
    sharing = workSharing(helper, BusyRule, context.ruleRegistry),
    { cost } = effect.data();

  // An effect from a save made before work was shared doesn't say what its job needs.
  if (!sharing || cost === undefined) {
    return null;
  }

  const states = workersAt(worker, BusyRule, sharing)
      .filter((unit: Unit): boolean => unit !== helper)
      .flatMap((unit: Unit): WorkerState[] => {
        const owed = jobEffect(unit, context.pendingEffects);

        return owed ? [stateOf(unit, owed.data(), Number(cost), context)] : [];
      }),
    rate = workRate(worker, context.ruleRegistry);

  return {
    job: Math.max(1, Math.ceil(Number(cost) / rate)),
    alone: turnsUntilDone(states, sharing),
    helped: turnsUntilDone(states, sharing, {
      arrivesIn: Math.max(0, Math.ceil(arrivesIn)),
      state: {
        cost: Number(cost),
        rate: workRate(helper, context.ruleRegistry),
        unit: helper,
        work: 0,
        worked: false,
      },
    }),
  };
};
