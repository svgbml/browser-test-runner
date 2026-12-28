'use strict';
// Everything that differs per tool and is needed in more than one place.
const TOOL = {
  id: 'browser-test-runner',          // name of the repository; also the prefix for everything stored in the browser
  version: '1.0.0',      // the release gets the same number, with a v in front
  file: 'Browser-Test-Runner.html',      // the finished program in dist/
  connect: ["https://raw.githubusercontent.com/svgbml/browser-test-runner/results/"],  // addresses the tool gets data from
};
if (typeof module !== 'undefined') module.exports = TOOL;
