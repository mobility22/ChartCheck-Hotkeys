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

function sliceFn(startMarker, endMarker) {
    const start = src.indexOf(startMarker);
    const end = src.indexOf(endMarker, start + startMarker.length);
    if (start < 0 || end < 0) return '';
    return src.slice(start, end);
}

ok('@version 3.81', /@version\s+3\.81\b/.test(src));
ok('no leftover 3.80', !/\b3\.80\b/.test(src));
ok('count lines use the compact total / standard / sbrt form', src.includes("return label + ' ' + total + ' / ' + standard + ' / ' + sbrt") && src.includes("formatSiteCount(\n            'ROS'") && src.includes("formatSiteCount(\n            'RCO'"));
ok('the long site count labels are not kept', !src.includes('Roseville Count:') && !src.includes('Rancho Count:'));

const reviewSrc = sliceFn('    async function reviewUntilFail', '    async function reviewApproveUntilFail');
const approveSrc = sliceFn('    async function reviewApproveUntilFail', '    // ============================================================\n    // Actions');
ok('review still counts each chart once', reviewSrc.split('recordReviewedChart(').length === 2);
ok('auto-approve still counts each chart once', approveSrc.split('recordReviewedChart(').length === 2);
ok('a counted chart increments its total once', sliceFn('    function recordReviewedChart(', '    // ============================================================\n    // Generic Finders').split('rosevilleReviewCount++').length === 2 && sliceFn('    function recordReviewedChart(', '    // ============================================================\n    // Generic Finders').split('ranchoReviewCount++').length === 2);

const course = new Function(
    "const VALID_CHECK_TEMPLATES = ['ROS_Standard', 'ROS_SBRT/SRS', 'RCO_Standard', 'RCO_SBRT'];\n"
    + 'const TEMPLATE_NOT_LOADED_WARNING = "not-loaded";\n'
    + 'const TEMPLATE_UNVERIFIED_WARNING = "unverified";\n'
    + fn('normalizeText')
    + fn('isValidSiteTemplate')
    + fn('isOakTemplateDefault')
    + fn('templateFamily')
    + fn('looseLabelKey')
    + fn('courseIdToken')
    + fn('courseGroupKey')
    + fn('currentCourseCandidates')
    + fn('preferredTemplatePool')
    + fn('courseSerial')
    + fn('newestCourseGroup')
    + fn('oakTemplateWarning')
    + fn('blankTemplateWarning')
    + fn('wrongSiteTemplateWarning')
    + fn('assessCurrentCourseTemplates')
    + fn('chooseCurrentCourseTemplates')
    + fn('countBucketForTemplate')
    + fn('countBucketForCourseRows')
    + fn('countBucketForAssessment')
    + '\nreturn { chooseCurrentCourseTemplates, countBucketForTemplate, countBucketForAssessment, courseSerial };'
)();

ok('course and bucket helpers extract', typeof course.chooseCurrentCourseTemplates === 'function' && course.courseSerial('C2- New') === 2);

function row(text, courseName, order) {
    return {
        text: text,
        courseName: courseName,
        visible: true,
        labeled: true,
        order: order
    };
}

function bucket(rows, fractionCourse) {
    const assessment = course.chooseCurrentCourseTemplates(rows, fractionCourse, 'roseville');
    return {
        bucket: course.countBucketForAssessment(assessment),
        names: (assessment.current || []).map(item => item.courseName)
    };
}

ok('Standard templates are Standard', course.countBucketForTemplate('ROS_Standard') === 'standard' && course.countBucketForTemplate('ROS_standard') === 'standard' && course.countBucketForTemplate('RCO_Standard') === 'standard');
ok('SBRT and SRS templates are SBRT', course.countBucketForTemplate('ROS_SBRT/SRS') === 'sbrt' && course.countBucketForTemplate('RCO_SBRT') === 'sbrt' && course.countBucketForTemplate('Plan_SRS') === 'sbrt');
ok('a blank, OAK, or unselected template is not Standard or SBRT', course.countBucketForTemplate('') === '' && course.countBucketForTemplate('OAK') === '' && course.countBucketForTemplate('Select') === '');

const olderSbrt = bucket([
    row('ROS_SBRT/SRS', 'C1- Old', 0),
    row('ROS_Standard', 'C2- New', 1),
    row('ROS_standard', 'C2- New', 2)
], 'C1- Old');
ok('an older SBRT course does not change a latest Standard course', olderSbrt.bucket === 'standard' && olderSbrt.names.every(name => name === 'C2- New'));

const olderSbrtLast = bucket([
    row('ROS_Standard', 'C2- New', 0),
    row('ROS_SBRT/SRS', 'C1- Old', 1)
], 'C1- Old');
ok('DOM order does not let the older SBRT course win', olderSbrtLast.bucket === 'standard' && olderSbrtLast.names.every(name => name === 'C2- New'));

const olderStandard = bucket([
    row('RCO_Standard', 'C1- Old', 0),
    row('RCO_SBRT', 'C3- Later', 1)
], 'C1- Old');
ok('an older Standard course does not change a latest SBRT course', olderStandard.bucket === 'sbrt' && olderStandard.names.every(name => name === 'C3- Later'));

const olderStandardFirst = bucket([
    row('RCO_SBRT', 'C2- New', 0),
    row('RCO_Standard', 'C1- Old', 1)
], 'C1- Old');
ok('DOM order does not let the older Standard course win', olderStandardFirst.bucket === 'sbrt');

const unknownLatest = bucket([
    row('ROS_SBRT/SRS', 'C1- Old', 0),
    row('', 'C2- New', 1)
], 'C1- Old');
ok('a latest course with no selected template is total-only', unknownLatest.bucket === '' && unknownLatest.names.every(name => name === 'C2- New'));

const mixedLatest = bucket([
    row('ROS_SBRT/SRS', 'C1- Old', 0),
    row('ROS_Standard', 'C2- New', 1),
    row('ROS_SBRT/SRS', 'C2- New', 2)
], 'C1- Old');
ok('a latest course split between Standard and SBRT is total-only', mixedLatest.bucket === '');

const countStart = src.indexOf('    const SITE_COUNT_KEYS = {');
const countEnd = src.indexOf('    // ============================================================\n    // Generic Finders');
ok('count helper extract', countEnd > countStart);
const countSrc = src.slice(countStart, countEnd);

function makeCounts(store, box) {
    return new Function(
        'rosevilleReviewCount',
        'ranchoReviewCount',
        'autoReviewCount',
        'GM_getValue',
        'GM_setValue',
        'updateOverlay',
        'console',
        'box',
        'function readCurrentCourseAssessment() {\n'
        + '  if (box.boom) throw new Error("unread");\n'
        + '  return box.assessment;\n'
        + '}\n'
        + 'function currentPatientId() {\n'
        + '  return box.chartId || "";\n'
        + '}\n'
        + countSrc
        + '\nreturn {\n'
        + '  loadSiteCounts, resetPersistedSiteCounts, recordReviewedChart, formatSiteCount, SITE_COUNT_KEYS,\n'
        + '  getRoseville: () => rosevilleReviewCount,\n'
        + '  getRancho: () => ranchoReviewCount,\n'
        + '  getRosevilleStandard: () => rosevilleStandardCount,\n'
        + '  getRosevilleSbrt: () => rosevilleSbrtCount,\n'
        + '  getRanchoStandard: () => ranchoStandardCount,\n'
        + '  getRanchoSbrt: () => ranchoSbrtCount,\n'
        + '  getAuto: () => autoReviewCount\n'
        + '};'
    )(
        0,
        0,
        0,
        (key, fallback) => (Object.prototype.hasOwnProperty.call(store, key) ? store[key] : fallback),
        (key, value) => { store[key] = value; },
        () => {},
        { log: (msg) => box.logs.push(msg) },
        box
    );
}

const box = {
    logs: [],
    boom: false,
    assessment: {
        current: [{ text: 'ROS_Standard', courseName: 'C2- New' }],
        described: [{ text: 'ROS_SBRT/SRS', courseName: 'C1- Old' }]
    }
};
const store = {};
const api = makeCounts(store, box);
ok('the displayed line is ROS total / standard / sbrt', api.formatSiteCount('ROS', 12, 9, 3) === 'ROS 12 / 9 / 3' && api.formatSiteCount('RCO', 4, 0, 4) === 'RCO 4 / 0 / 4');

api.recordReviewedChart('roseville');
ok('one chart counts once, and an older described course is ignored', api.getRoseville() === 1 && api.getRosevilleStandard() === 1 && api.getRosevilleSbrt() === 0 && api.getAuto() === 1);

box.assessment = {
    current: [{ text: 'RCO_SBRT', courseName: 'C2- New' }],
    described: [{ text: 'RCO_Standard', courseName: 'C1- Old' }]
};
api.recordReviewedChart('rancho');
ok('Rancho latest SBRT counts as SBRT even when the older course is Standard', api.getRancho() === 1 && api.getRanchoStandard() === 0 && api.getRanchoSbrt() === 1);

box.assessment = { current: [{ text: '' }] };
api.recordReviewedChart('roseville');
ok('a blank template is not counted', api.getRoseville() === 1 && api.getRosevilleStandard() === 1 && api.getRosevilleSbrt() === 0 && api.getAuto() === 3);
ok('standard plus sbrt never exceeds the total', api.getRosevilleStandard() + api.getRosevilleSbrt() <= api.getRoseville() && api.getRanchoStandard() + api.getRanchoSbrt() <= api.getRancho());

box.assessment = { current: [{ text: 'Select' }] };
api.recordReviewedChart('roseville');
ok('an unselected template is not counted', api.getRoseville() === 1 && api.getRosevilleStandard() === 1 && api.getRosevilleSbrt() === 0);

box.boom = true;
api.recordReviewedChart('roseville');
ok('a failed template read still counts the total once', api.getRoseville() === 2 && api.getRosevilleStandard() === 1 && api.getRosevilleSbrt() === 0);

ok('the split counts are stored on their own keys', store[api.SITE_COUNT_KEYS.roseville] === 2 && store[api.SITE_COUNT_KEYS.rosevilleStandard] === 1 && store[api.SITE_COUNT_KEYS.rosevilleSbrt] === 0 && store[api.SITE_COUNT_KEYS.rancho] === 1 && store[api.SITE_COUNT_KEYS.ranchoSbrt] === 1 && store[api.SITE_COUNT_KEYS.ranchoStandard] === 0);

const reloadBox = { logs: [], boom: false, assessment: null, chartId: '' };
const reloaded = makeCounts(store, reloadBox);
reloaded.loadSiteCounts();
ok('reload restores total, standard, and sbrt', reloaded.getRoseville() === 2 && reloaded.getRosevilleStandard() === 1 && reloaded.getRosevilleSbrt() === 0 && reloaded.getRancho() === 1 && reloaded.getRanchoSbrt() === 1);

const missing = makeCounts({}, { logs: [], boom: false, assessment: null });
missing.loadSiteCounts();
ok('missing stored counters load as 0', missing.getRoseville() === 0 && missing.getRosevilleStandard() === 0 && missing.getRosevilleSbrt() === 0 && missing.getRancho() === 0 && missing.getRanchoStandard() === 0 && missing.getRanchoSbrt() === 0);

const invalidStore = {};
const invalid = makeCounts(invalidStore, { logs: [], boom: false, assessment: null });
['chartcheck.rosevilleReviewCount', 'chartcheck.rosevilleStandardCount', 'chartcheck.rosevilleSbrtCount', 'chartcheck.ranchoReviewCount', 'chartcheck.ranchoStandardCount', 'chartcheck.ranchoSbrtCount'].forEach((key, index) => {
    invalidStore[key] = index % 2 ? 'nope' : -3;
});
invalid.loadSiteCounts();
ok('invalid stored counters load as 0', invalid.getRoseville() === 0 && invalid.getRosevilleStandard() === 0 && invalid.getRosevilleSbrt() === 0 && invalid.getRancho() === 0 && invalid.getRanchoStandard() === 0 && invalid.getRanchoSbrt() === 0);

reloaded.resetPersistedSiteCounts();
ok('reset clears total, standard, and sbrt', reloaded.getRoseville() === 0 && reloaded.getRosevilleStandard() === 0 && reloaded.getRosevilleSbrt() === 0 && reloaded.getRancho() === 0 && reloaded.getRanchoStandard() === 0 && reloaded.getRanchoSbrt() === 0);
ok('reset persists the zeros', store[api.SITE_COUNT_KEYS.rosevilleStandard] === 0 && store[api.SITE_COUNT_KEYS.rosevilleSbrt] === 0 && store[api.SITE_COUNT_KEYS.ranchoStandard] === 0 && store[api.SITE_COUNT_KEYS.ranchoSbrt] === 0 && store[api.SITE_COUNT_KEYS.roseville] === 0 && store[api.SITE_COUNT_KEYS.rancho] === 0);
ok('reset clears the chart keys', store[api.SITE_COUNT_KEYS.seen] === '{}');

const chartA = 'c-100';
const chartB = 'c-200';
reloadBox.boom = false;
reloadBox.chartId = chartA;
reloadBox.assessment = { current: [{ text: '' }] };
reloaded.recordReviewedChart('roseville');
reloaded.recordReviewedChart('roseville');
ok('restarting a blank chart does not count it', reloaded.getRoseville() === 0 && reloaded.getRosevilleStandard() === 0 && reloaded.getRosevilleSbrt() === 0);
ok('the stored chart key is a hash and the internal id is not stored', (() => {
    const saved = String(store[api.SITE_COUNT_KEYS.seen] || '');
    return saved.indexOf(chartA) < 0 && /[0-9a-f]{32}/.test(saved) && saved.indexOf('skip') >= 0;
})());

reloadBox.assessment = { current: [{ text: 'Select' }] };
reloaded.recordReviewedChart('roseville');
ok('an unselected restart of the same chart is still not counted', reloaded.getRoseville() === 0);

reloadBox.assessment = { current: [{ text: 'ROS_Standard', courseName: 'C2- New' }] };
reloaded.recordReviewedChart('roseville');
ok('a template read on restart counts the chart once', reloaded.getRoseville() === 1 && reloaded.getRosevilleStandard() === 1 && reloaded.getRosevilleSbrt() === 0);
reloaded.recordReviewedChart('roseville');
ok('another restart of that chart does not count again', reloaded.getRoseville() === 1 && reloaded.getRosevilleStandard() === 1 && reloaded.getAuto() === 5);

reloadBox.chartId = chartB;
reloadBox.assessment = { current: [{ text: 'RCO_SBRT', courseName: 'C2- New' }] };
reloaded.recordReviewedChart('rancho');
reloaded.recordReviewedChart('rancho');
ok('a different chart still counts once', reloaded.getRancho() === 1 && reloaded.getRanchoSbrt() === 1 && reloaded.getRanchoStandard() === 0);

const kept = makeCounts(store, { logs: [], boom: false, assessment: { current: [{ text: 'RCO_SBRT', courseName: 'C2- New' }] }, chartId: chartB });
kept.loadSiteCounts();
kept.recordReviewedChart('rancho');
ok('reload keeps the chart key so the same chart is not counted again', kept.getRancho() === 1 && kept.getRanchoSbrt() === 1 && String(store[api.SITE_COUNT_KEYS.seen] || '').indexOf(chartB) < 0);

reloadBox.chartId = 'c-300';
reloadBox.boom = true;
reloadBox.assessment = null;
reloaded.recordReviewedChart('roseville');
reloaded.recordReviewedChart('roseville');
ok('an unreadable chart counts in the total once across a restart', reloaded.getRoseville() === 2 && reloaded.getRosevilleStandard() === 1 && reloaded.getRosevilleSbrt() === 0);
reloadBox.boom = false;
reloadBox.assessment = { current: [{ text: 'ROS_SBRT/SRS', courseName: 'C2- New' }] };
reloaded.recordReviewedChart('roseville');
ok('a later SBRT read updates that one entry', reloaded.getRoseville() === 2 && reloaded.getRosevilleStandard() === 1 && reloaded.getRosevilleSbrt() === 1);
reloaded.recordReviewedChart('roseville');
ok('the updated entry does not count a second time', reloaded.getRoseville() === 2 && reloaded.getRosevilleSbrt() === 1);
ok('standard plus sbrt still never exceeds the total', reloaded.getRosevilleStandard() + reloaded.getRosevilleSbrt() <= reloaded.getRoseville() && reloaded.getRanchoStandard() + reloaded.getRanchoSbrt() <= reloaded.getRancho());

reloadBox.chartId = 'c-400';
reloadBox.assessment = { current: [{ text: 'OAK' }] };
const oakBefore = reloaded.getRoseville();
reloaded.recordReviewedChart('roseville');
reloaded.recordReviewedChart('roseville');
ok('an OAK template still counts in the total once', reloaded.getRoseville() === oakBefore + 1 && reloaded.getRosevilleStandard() === 1);

reloadBox.chartId = chartB;
reloadBox.boom = false;
reloadBox.assessment = { current: [{ text: '' }] };
const ranchoBeforeBlank = reloaded.getRancho();
const ranchoSbrtBeforeBlank = reloaded.getRanchoSbrt();
reloaded.recordReviewedChart('rancho');
ok('a blank reread does not drop a chart that already had a template', reloaded.getRancho() === ranchoBeforeBlank && reloaded.getRanchoSbrt() === ranchoSbrtBeforeBlank);

reloadBox.chartId = 'c-500';
reloadBox.boom = true;
const beforeUnread = reloaded.getRancho();
reloaded.recordReviewedChart('rancho');
ok('an unreadable chart counts in the Rancho total once', reloaded.getRancho() === beforeUnread + 1);
reloadBox.boom = false;
reloadBox.assessment = { current: [{ text: '' }] };
reloaded.recordReviewedChart('rancho');
ok('a later blank read removes that total-only entry', reloaded.getRancho() === beforeUnread && reloaded.getRanchoSbrt() === ranchoSbrtBeforeBlank);

reloadBox.chartId = chartA;
reloadBox.assessment = { current: [{ text: 'ROS_Standard', courseName: 'C2- New' }] };
reloaded.resetPersistedSiteCounts();
reloaded.recordReviewedChart('roseville');
ok('the counter reset lets the same chart count again', reloaded.getRoseville() === 1 && reloaded.getRosevilleStandard() === 1 && store[api.SITE_COUNT_KEYS.seen].indexOf(chartA) < 0);

if (failed) {
    process.exitCode = 1;
    console.log(failed + ' failed');
} else {
    console.log('all passed');
}
