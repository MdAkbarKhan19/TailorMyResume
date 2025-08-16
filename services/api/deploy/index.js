"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.testHandler = exports.resultHandler = exports.statusHandler = exports.generateHandler = void 0;
// Export all handlers for CDK deployment
var generate_1 = require("./routes/generate");
Object.defineProperty(exports, "generateHandler", { enumerable: true, get: function () { return generate_1.handler; } });
var status_1 = require("./routes/status");
Object.defineProperty(exports, "statusHandler", { enumerable: true, get: function () { return status_1.handler; } });
var result_1 = require("./routes/result");
Object.defineProperty(exports, "resultHandler", { enumerable: true, get: function () { return result_1.handler; } });
var test_1 = require("./test");
Object.defineProperty(exports, "testHandler", { enumerable: true, get: function () { return test_1.handler; } });
