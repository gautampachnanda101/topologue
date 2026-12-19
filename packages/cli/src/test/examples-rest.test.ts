import { exampleSuite, SLOW_EXAMPLES } from './example-suite.js';

exampleSuite((name) => !SLOW_EXAMPLES.includes(name));
