"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.workRate = exports.answeredWorkRate = void 0;
const WorkRate_1 = require("./Rules/WorkRate");
/** The first `WorkRate` answer for `unit` that is above 0 and finite, or `undefined` with none. */
const answeredWorkRate = (unit, ruleRegistry) => {
    const rate = ruleRegistry
        .process(WorkRate_1.default, unit)
        .find((answer) => answer !== undefined);
    return rate !== undefined && rate > 0 && Number.isFinite(rate)
        ? rate
        : undefined;
};
exports.answeredWorkRate = answeredWorkRate;
/** How many turns' work `unit` does in one: its `WorkRate`, or 1. */
const workRate = (unit, ruleRegistry) => { var _a; return (_a = (0, exports.answeredWorkRate)(unit, ruleRegistry)) !== null && _a !== void 0 ? _a : 1; };
exports.workRate = workRate;
exports.default = exports.workRate;
//# sourceMappingURL=workRate.js.map