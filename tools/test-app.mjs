// Module-level smoke test for the UI shell. This does not fake the DOM; it
// catches import cycles, syntax errors, and missing exports before a browser
// playtest.
import assert from 'node:assert/strict';
import { boot } from '../js/app.js';

assert.equal(typeof boot, 'function');
console.log('  ok  app module and UI imports load cleanly\n');
