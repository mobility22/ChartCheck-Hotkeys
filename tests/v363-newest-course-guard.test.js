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

const OAK = 'The check template is OAK. Change it to the RCO template for this course. Review is stopped.';
const BLANK = 'The check template is not selected. Select the RCO template for this course. Review is stopped.';
const UNVERIFIED = 'Template needed / cannot verify template';
const WRONG = 'The check template does not match this site. Change it to the RCO template. Review is stopped.';

ok('@version 3.73', /@version\s+3\.73\b/.test(src));
ok('no leftover 3.72', !/\b3\.72\b/.test(src));
ok('the template guard reads the page on every check', /async function haltReviewIfOakTemplate\(\) \{\s*const assessment = await waitForCurrentCourseAssessment\(readCurrentCourseAssessment\)/.test(src));
ok('review, auto-approve, and approve once all use the template guard', /async function reviewUntilFail[\s\S]*await haltReviewIfOakTemplate\(\)/.test(src) && /async function reviewApproveUntilFail[\s\S]*await haltReviewIfOakTemplate\(\)/.test(src) && /function approveOnce\(\) \{[\s\S]*await haltReviewIfOakTemplate\(\)/.test(src));

const helpers = new Function(
    "const VALID_CHECK_TEMPLATES = ['ROS_Standard', 'ROS_SBRT/SRS', 'RCO_Standard', 'RCO_SBRT'];\n"
    + 'const OAK_TEMPLATE_WARNING = ' + JSON.stringify(OAK) + ';\n'
    + 'const BLANK_TEMPLATE_WARNING = ' + JSON.stringify(BLANK) + ';\n'
    + 'const TEMPLATE_NOT_LOADED_WARNING = "not-loaded";\n'
    + 'const TEMPLATE_UNVERIFIED_WARNING = ' + JSON.stringify(UNVERIFIED) + ';\n'
    + 'const WRONG_SITE_TEMPLATE_WARNING = ' + JSON.stringify(WRONG) + ';\n'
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
    + '\nreturn { assessCurrentCourseTemplates, chooseCurrentCourseTemplates, courseSerial };'
)();

ok('newest-course helpers extract', typeof helpers.assessCurrentCourseTemplates === 'function' && helpers.courseSerial('C2- New') === 2 && helpers.courseSerial('Course 1') === 1);

function row(text, course, order, extra) {
    return Object.assign({
        text: text,
        courseName: course,
        visible: true,
        labeled: true,
        order: order
    }, extra || {});
}

const bothOak = helpers.assessCurrentCourseTemplates([
    row('RCO_Standard', 'C1- Old', 0),
    row('OAK standard', 'C2- New', 1)
], 'C1- Old', 'rancho');
ok('Rancho older RCO and current OAK stops on the newer course', bothOak.status === 'oak' && bothOak.warning === OAK && bothOak.current.length === 1 && bothOak.current[0].courseName === 'C2- New');

const olderOakCurrentOak = helpers.assessCurrentCourseTemplates([
    row('OAK standard', 'C1- Old', 0),
    row('OAK Standard', 'C2- New', 1)
], 'C1- Old', 'rancho');
ok('Rancho older OAK and current OAK stops', olderOakCurrentOak.status === 'oak' && olderOakCurrentOak.warning === OAK);

const olderOakCurrentRco = helpers.assessCurrentCourseTemplates([
    row('OAK standard', 'C1- Old', 0),
    row('RCO standard', 'C2- New', 1)
], 'C1- Old', 'rancho');
ok('Rancho older OAK and current RCO proceeds', olderOakCurrentRco.status === 'ok' && olderOakCurrentRco.current.length === 1 && olderOakCurrentRco.current[0].text === 'RCO standard');

const fractionOnOlder = helpers.assessCurrentCourseTemplates([
    row('RCO_Standard', 'C1- Old', 0),
    row('OAK standard', 'C2- New', 1)
], 'C1- Old', 'rancho');
ok('a fraction total on the older course does not hide the newer OAK course', fractionOnOlder.status === 'oak');

const wrongSite = helpers.assessCurrentCourseTemplates([
    row('RCO_Standard', 'C1- Old', 0),
    row('ROS_Standard', 'C2- New', 1)
], '', 'rancho');
ok('a ROS template on the newer Rancho course stops', wrongSite.status === 'wrong-site' && wrongSite.warning === WRONG);

const blank = helpers.assessCurrentCourseTemplates([
    row('RCO_Standard', 'C1- Old', 0),
    row('', 'C2- New', 1)
], '', 'rancho');
ok('a blank template on the newer course stops', blank.status === 'blank' && blank.warning === BLANK);

const unnamed = helpers.assessCurrentCourseTemplates([
    row('RCO_Standard', 'Old plan', 0),
    row('OAK standard', 'New plan', 1)
], '', 'rancho');
ok('two courses without course numbers stop instead of passing', unnamed.status === 'unverified' && unnamed.warning === UNVERIFIED);

const unlabeled = helpers.assessCurrentCourseTemplates([
    row('RCO_Standard', 'C1- Old', 0),
    row('OAK standard', '', 1)
], 'C1- Old', 'rancho');
ok('a template dropdown with no course name stops instead of passing', unlabeled.status === 'unverified');

const dropped = helpers.chooseCurrentCourseTemplates([
    row('RCO_Standard', 'C1- Old', 0),
    row('OAK standard', 'C2- New', 1, { labeled: false })
], 'C1- Old', 'rancho');
ok('a visible newer course is still checked when it is not marked labeled', dropped.status === 'oak' && dropped.current.length === 1 && dropped.current[0].courseName === 'C2- New');

const hiddenOlder = helpers.chooseCurrentCourseTemplates([
    row('OAK standard', 'C1- Old', 0, { visible: false }),
    row('RCO standard', 'C2- New', 1)
], 'C1- Old', 'rancho');
ok('a hidden older OAK course does not stop the newer RCO course', hiddenOlder.status === 'ok');

const roseville = helpers.assessCurrentCourseTemplates([
    row('OAK_standard', 'C1- Old', 0),
    row('ROS_Standard', 'C2- New', 1)
], 'C1- Old', 'roseville');
ok('Roseville older OAK and current ROS proceeds', roseville.status === 'ok');

if (failed) {
    process.exitCode = 1;
    console.log(failed + ' failed');
} else {
    console.log('all passed');
}
