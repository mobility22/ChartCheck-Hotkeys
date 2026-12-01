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
    const marker = 'function ' + name + '(';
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

const OAK = 'The check template is OAK. Change it to the RCO or ROS template for this course. Review is stopped.';
const BLANK = 'The check template is not selected. Select the RCO or ROS template for this course. Review is stopped.';
const NOT_LOADED = 'Template not loaded. The current course check template did not appear. Review is stopped.';
const UNVERIFIED = 'Template needed / cannot verify template';

ok('@version 3.79', /@version\s+3\.79\b/.test(src));
ok('no leftover 3.78', !/\b3\.78\b/.test(src));
ok('OAK warning is unchanged', src.includes(OAK));
ok('blank template warning is present', src.includes(BLANK));
ok('not-loaded warning is present', src.includes(NOT_LOADED));
ok('unverified warning is present', src.includes(UNVERIFIED));
ok('manual Q/W buttons select the 3.56 option names', src.includes("applyClickedTemplate('ROS_Standard')") && src.includes("applyClickedTemplate('ROS_SBRT/SRS')") && src.includes("applyClickedTemplate('RCO_Standard')") && src.includes("applyClickedTemplate('RCO_SBRT')"));
ok('Q does not write a template dropdown', (() => {
    const start = src.indexOf('async function applyClickedTemplate(');
    const end = src.indexOf('function oakTemplateWarning', start);
    const body = src.slice(start, end);
    return start >= 0 && end > start && !/select\.value\s*=/.test(body) && !/selectedIndex\s*=/.test(body) && !/\.click\(/.test(body) && !/dispatchEvent\(/.test(body);
})());
ok('automatic paths do not click Yes, update', !/function (reviewUntilFail|reviewApproveUntilFail|approveOnce|refreshPatientSiteGray|haltReviewIfOakTemplate|ensureReviewTemplates)\([\s\S]*?clickYesUpdate\(/.test(src));
ok('unused check-ready helpers stay gone', !src.includes('function areChecksReady(') && !src.includes('function hasCheckResults(') && !src.includes('function isLoadNextEnabled(') && !src.includes('dialogPollMs') && !src.includes('dialogTimeoutMs'));
ok('template decision has no auto branch', !src.includes("action: 'auto'"));
ok('approve once checks the template before clicking', /function approveOnce\(\) \{[\s\S]*await haltReviewIfOakTemplate\(\)[\s\S]*Approve and Load Next/.test(src));
ok('auto-approve checks the template before clicking', /async function reviewApproveUntilFail[\s\S]*await haltReviewIfOakTemplate\(\)[\s\S]*approveBtn\.click\(\)/.test(src));
ok('review checks the template before continuing', /async function reviewUntilFail[\s\S]*await haltReviewIfOakTemplate\(\)[\s\S]*ensureReviewTemplates\(\)/.test(src));
ok('empty template cache can be reused after a finished scan', /function templateSelectCacheReusable\(\)[\s\S]*templateSelectsScanned/.test(src) && !/cachedTemplateSelects\.length > 0/.test(src));

const helpers = new Function(
    "const VALID_CHECK_TEMPLATES = ['ROS_Standard', 'ROS_SBRT/SRS', 'RCO_Standard', 'RCO_SBRT'];\n"
    + 'const OAK_TEMPLATE_WARNING = ' + JSON.stringify(OAK) + ';\n'
    + 'const BLANK_TEMPLATE_WARNING = ' + JSON.stringify(BLANK) + ';\n'
    + 'const TEMPLATE_NOT_LOADED_WARNING = ' + JSON.stringify(NOT_LOADED) + ';\n'
    + 'const TEMPLATE_UNVERIFIED_WARNING = ' + JSON.stringify(UNVERIFIED) + ';\n'
    + fn('normalizeText')
    + fn('looseLabelKey')
    + fn('courseIdToken')
    + fn('isValidSiteTemplate')
    + fn('isOakTemplateDefault')
    + fn('templateFamily')
    + fn('courseGroupKey')
    + fn('currentCourseCandidates')
    + fn('courseSerial')
    + fn('newestCourseGroup')
    + fn('fractionCourseKeyFromRows')
    + fn('oakTemplateWarning')
    + fn('blankTemplateWarning')
    + fn('wrongSiteTemplateWarning')
    + fn('assessCurrentCourseTemplates')
    + fn('isFirstListRow')
    + '\nreturn { assessCurrentCourseTemplates, currentCourseCandidates, fractionCourseKeyFromRows, isFirstListRow, isOakTemplateDefault };'
)();

ok('helper extract', typeof helpers.assessCurrentCourseTemplates === 'function');

function row(text, courseName, extra) {
    return Object.assign({
        text: text,
        courseName: courseName,
        visible: true,
        labeled: true
    }, extra || {});
}

const olderOak = helpers.assessCurrentCourseTemplates([
    row('OAK_Standard', 'C1- Alpha'),
    row('ROS_Standard', 'C2-Beta')
], 'C2-Beta');
ok('an older course on OAK does not stop review', olderOak.status === 'ok' && olderOak.warning === '');

const currentOak = helpers.assessCurrentCourseTemplates([
    row('ROS_SBRT/SRS', 'C1- Alpha'),
    row('OAK_standard', 'C2-Beta')
], 'C2-Beta');
ok('the current course on OAK stops with the OAK warning', currentOak.status === 'oak' && currentOak.warning === OAK && currentOak.note === OAK);

const blank = helpers.assessCurrentCourseTemplates([
    row('', 'C2-Beta', { red: true })
], 'C2-Beta');
ok('a blank current-course dropdown stops with a warning and a note', blank.status === 'blank' && blank.warning === BLANK && blank.note === BLANK);

const ros = helpers.assessCurrentCourseTemplates([
    row('ROS_Standard', 'C2-Beta'),
    row('ROS_SBRT/SRS', 'C2-Beta')
], '');
ok('ROS templates on the only current course proceed', ros.status === 'ok');

const rco = helpers.assessCurrentCourseTemplates([
    row('RCO_Standard', 'C3- Gamma'),
    row('RCO_SBRT', 'C3- Gamma')
], 'C3- Gamma');
ok('RCO templates proceed', rco.status === 'ok');

const notLoaded = helpers.assessCurrentCourseTemplates([], '');
ok('missing dropdowns are not-loaded instead of a pass', notLoaded.status === 'not-loaded' && notLoaded.warning === NOT_LOADED);

const numbered = helpers.assessCurrentCourseTemplates([
    row('OAK_Standard', 'C1- Alpha'),
    row('ROS_Standard', 'C2-Beta')
], '');
ok('the higher course number is current when there is no fraction name', numbered.status === 'ok' && numbered.current.length === 1 && numbered.current[0].text === 'ROS_Standard');

const unverified = helpers.assessCurrentCourseTemplates([
    row('OAK_Standard', 'Alpha plan'),
    row('ROS_Standard', 'Beta plan')
], '');
ok('two courses without course numbers stop instead of guessing', unverified.status === 'unverified' && unverified.warning === UNVERIFIED);

const hidden = helpers.currentCourseCandidates([
    row('OAK_Standard', 'C1- Alpha', { visible: false, labeled: true }),
    row('ROS_Standard', 'C2-Beta', { visible: true, labeled: false }),
    row('RCO_Standard', 'C2-Beta', { visible: true, labeled: true })
]);
ok('hidden and unlabeled dropdowns are not treated as the current course', hidden.length === 1 && hidden[0].text === 'RCO_Standard');

const fraction = helpers.fractionCourseKeyFromRows([
    { courseName: 'C1- Alpha', totalFractions: null },
    { courseName: 'C2-Beta', totalFractions: 17 },
    { courseName: 'C2- Beta', totalFractions: 17 }
]);
ok('one known fraction course identifies the current course', fraction === 'C2-Beta' || fraction === 'C2- Beta');

const ambiguousFractions = helpers.fractionCourseKeyFromRows([
    { courseName: 'C1- Alpha', totalFractions: 10 },
    { courseName: 'C2-Beta', totalFractions: 17 }
]);
ok('two fraction courses are not guessed', ambiguousFractions === '');

function li(tag) {
    return { tagName: tag, parentElement: null };
}
const parent = { children: [] };
const first = li('LI');
const second = li('LI');
const note = li('DIV');
first.parentElement = parent;
second.parentElement = parent;
parent.children = [note, first, second];
ok('the first patient row is the top of the list', helpers.isFirstListRow(first) === true);
ok('a later patient row is not the top of the list', helpers.isFirstListRow(second) === false);
ok('a row with no parent is not treated as the top', helpers.isFirstListRow({ tagName: 'LI' }) === false);

const cache = new Function(
    'state',
    'let pageScanDirty = state.dirty;\n'
    + 'let templateSelectsScanned = state.scanned;\n'
    + 'let cachedTemplateSelects = state.cached;\n'
    + 'function isConnectedNode(node){ return !!node && node.isConnected !== false; }\n'
    + fn('templateSelectCacheReusable')
    + '\nreturn templateSelectCacheReusable;'
);
const empty = [{ isConnected: true }];
ok('a finished empty scan is reused', cache({ dirty: false, scanned: true, cached: [] })() === true);
ok('an unfinished empty cache is not reused', cache({ dirty: false, scanned: false, cached: [] })() === false);
ok('a dirty scan is not reused', cache({ dirty: true, scanned: true, cached: empty })() === false);

const waiter = new Function(
    'S',
    'const TEMPLATE_LOAD_WAIT_MS = 5000;\nconst TEMPLATE_LOAD_POLL_MS = 250;\n'
    + 'async function sleep(ms){ S.sleeps.push(ms); }\n'
    + fn('waitForCurrentCourseAssessment')
    + '\nreturn waitForCurrentCourseAssessment;'
);
(async () => {
    const loaded = { sleeps: [] };
    let reads = 0;
    const found = await waiter(loaded)(() => {
        reads++;
        return reads < 3
            ? { status: 'not-loaded', warning: NOT_LOADED }
            : { status: 'ok', warning: '' };
    });
    ok('the load wait polls until the dropdown appears', found.status === 'ok' && reads === 3 && loaded.sleeps.length === 2 && loaded.sleeps.every(ms => ms === 250));

    const missing = { sleeps: [] };
    let missed = 0;
    const gaveUp = await waiter(missing)(() => {
        missed++;
        return { status: 'not-loaded', warning: NOT_LOADED };
    });
    ok('the load wait stops with not-loaded after the bounded polls', gaveUp.status === 'not-loaded' && gaveUp.warning === NOT_LOADED && missed === 20 && missing.sleeps.length === 19);

    if (failed) {
        process.exitCode = 1;
        console.log(failed + ' failed');
    } else {
        console.log('all passed');
    }
})();
