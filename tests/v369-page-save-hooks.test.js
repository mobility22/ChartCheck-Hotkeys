const fs = require('fs');
const path = require('path');

const srcPath = process.argv[2] || path.join(__dirname, '..', 'ChartCheck-Hotkeys.user.js');
const src = fs.readFileSync(srcPath, 'utf8');
let failed = 0;

function ok(name, cond) {
    console.log((cond ? 'PASS ' : 'FAIL ') + name);
    if (!cond) failed++;
}

function fn(name) {
    const marker = "function " + name + "(";
    const start = src.indexOf(marker);
    if (start < 0) return '';
    const lineStart = src.lastIndexOf('\n', start);
    const next = src.indexOf('\n    function ', start + marker.length);
    const nextAsync = src.indexOf('\n    async function ', start + marker.length);
    let end = next;
    if (nextAsync >= 0 && (end < 0 || nextAsync < end)) end = nextAsync;
    if (lineStart < 0 || end < 0) return '';
    return src.slice(lineStart, end);
}

ok('@version 3.70', /@version\s+3\.70\b/.test(src));
ok('no leftover 3.69', !/\b3\.69\b/.test(src));
ok('the script can reach the page window', src.includes('@grant        unsafeWindow') && src.includes('function pageWindow('));
ok('Yes uses the 3.60 text click', /function clickYesUpdate\(robust\) \{[\s\S]*?findElementByText\('Yes, update'\)[\s\S]*?yes\.click\(\)/.test(src));
ok('Apply uses the 3.60 button click', /item\.textContent\.trim\(\) === 'Apply Check Templates Update'[\s\S]*?button\.click\(\)/.test(src));
ok('resource names come from the performance timeline', src.includes("getEntriesByType('resource')") && src.includes("initiatorType"));

const helpers = new Function(
    fn('normalizeText')
    + fn('pageWindow')
    + fn('hookScopeName')
    + fn('diffResourcePaths')
    + fn('safeRequestPath')
    + fn('formatResourceReport')
    + fn('describeControl')
    + '\nreturn { pageWindow, hookScopeName, diffResourcePaths, safeRequestPath, formatResourceReport, describeControl };'
)();

const previousUnsafe = global.unsafeWindow;
global.unsafeWindow = { document: { page: true } };
ok('hooks prefer the page window over the sandbox window', helpers.pageWindow() === global.unsafeWindow && helpers.hookScopeName() === 'page');
delete global.unsafeWindow;
if (previousUnsafe !== undefined) global.unsafeWindow = previousUnsafe;
ok('without a page window the hooks say sandbox', helpers.hookScopeName() === 'sandbox');

const fresh = helpers.diffResourcePaths(
    ['/templates', '/patient/:id/check'],
    ['/templates', '/patient/:id/check', '/patient/:id/save']
);
ok('new resource entries are kept', fresh.length === 1 && fresh[0] === '/patient/:id/save');
ok('a resource path drops the id and the query', helpers.safeRequestPath('/patient/123456/save?x=1') === '/patient/:id/save' && helpers.safeRequestPath('/patient/123456/save?x=1').indexOf('123456') < 0);
ok('no new resource is reported as none', helpers.formatResourceReport([]) === 'Resources: none');
ok('resource paths stay in the note', helpers.formatResourceReport(fresh) === 'Resources: /patient/:id/save');

const clicked = {
    tagName: 'BUTTON',
    className: 'mat-button p-element user12345 extra',
    textContent: 'Yes, update',
    getAttribute(name) { return name === 'role' ? 'button' : ''; }
};
const described = helpers.describeControl(clicked);
ok('the clicked control note has tag, class, and text only', described.indexOf('button.mat-button') === 0 && described.indexOf('role=button') > 0 && described.indexOf('"Yes, update"') > 0 && described.indexOf('user12345') < 0 && described.indexOf('extra') < 0);
ok('a missing control is named none', helpers.describeControl(null) === 'none');

if (failed) {
    process.exitCode = 1;
    console.log(failed + ' failed');
} else {
    console.log('all passed');
}
