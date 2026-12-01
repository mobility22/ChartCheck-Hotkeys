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

const OAK_RCO = 'The check template is OAK. Change it to the RCO template for this course. Review is stopped.';
const OAK_ROS = 'The check template is OAK. Change it to the ROS template for this course. Review is stopped.';
const OAK_EITHER = 'The check template is OAK. Change it to the RCO or ROS template for this course. Review is stopped.';
const BLANK_RCO = 'The check template is not selected. Select the RCO template for this course. Review is stopped.';
const BLANK_ROS = 'The check template is not selected. Select the ROS template for this course. Review is stopped.';
const BLANK_EITHER = 'The check template is not selected. Select the RCO or ROS template for this course. Review is stopped.';
const WRONG_RCO = 'The check template does not match this site. Change it to the RCO template. Review is stopped.';
const WRONG_ROS = 'The check template does not match this site. Change it to the ROS template. Review is stopped.';
const WRONG_EITHER = 'The check template does not match this site. Rancho needs an RCO template and Roseville needs a ROS template. Review is stopped.';

ok('@version 3.79', /@version\s+3\.79\b/.test(src));
ok('no leftover 3.78', !/\b3\.78\b/.test(src));
ok('template warnings do not call alert', !src.includes('alert('));
ok('the template guard still writes the review note and stops', /async function haltReviewIfOakTemplate\(\) \{[\s\S]*?setReviewNote\(assessment\.note \|\| assessment\.warning[\s\S]*?return true;/.test(src));
ok('a manual template check still writes the review note', /async function applyClickedTemplate\([\s\S]*?setReviewNote\(note, ''\)/.test(src));

const helpers = new Function(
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
    + fn('courseSerial')
    + fn('newestCourseGroup')
    + fn('oakTemplateWarning')
    + fn('blankTemplateWarning')
    + fn('wrongSiteTemplateWarning')
    + fn('assessCurrentCourseTemplates')
    + '\nreturn { assessCurrentCourseTemplates, oakTemplateWarning, blankTemplateWarning, wrongSiteTemplateWarning };'
)();

ok('warning helpers extract', typeof helpers.oakTemplateWarning === 'function');

function row(text, course) {
    return { text: text, courseName: course, visible: true, labeled: true, order: 0 };
}

const ranchoOak = helpers.assessCurrentCourseTemplates([row('OAK standard', 'C2- New')], '', 'rancho');
ok('Rancho OAK warning names only RCO', ranchoOak.status === 'oak' && ranchoOak.warning === OAK_RCO && ranchoOak.note === OAK_RCO && !/ROS/.test(ranchoOak.warning));

const roseOak = helpers.assessCurrentCourseTemplates([row('OAK standard', 'C2- New')], '', 'roseville');
ok('Roseville OAK warning names only ROS', roseOak.status === 'oak' && roseOak.warning === OAK_ROS && !/RCO/.test(roseOak.warning));

const unknownOak = helpers.assessCurrentCourseTemplates([row('OAK standard', 'C2- New')], '', '');
ok('an unknown site keeps the RCO or ROS OAK warning', unknownOak.warning === OAK_EITHER);

const ranchoBlank = helpers.assessCurrentCourseTemplates([row('', 'C2- New')], '', 'rancho');
ok('Rancho blank warning names only RCO', ranchoBlank.status === 'blank' && ranchoBlank.warning === BLANK_RCO && !/ROS/.test(ranchoBlank.warning));

const roseBlank = helpers.assessCurrentCourseTemplates([row('', 'C2- New')], '', 'roseville');
ok('Roseville blank warning names only ROS', roseBlank.status === 'blank' && roseBlank.warning === BLANK_ROS && !/RCO/.test(roseBlank.warning));

const unknownBlank = helpers.assessCurrentCourseTemplates([row('', 'C1- Only')], '', '');
ok('an unknown site keeps the RCO or ROS blank warning', unknownBlank.warning === BLANK_EITHER);

const ranchoWrong = helpers.assessCurrentCourseTemplates([row('ROS_Standard', 'C2- New')], '', 'rancho');
ok('Rancho wrong-site warning names only RCO', ranchoWrong.status === 'wrong-site' && ranchoWrong.warning === WRONG_RCO && !/ROS|Roseville/.test(ranchoWrong.warning));

const roseWrong = helpers.assessCurrentCourseTemplates([row('RCO_Standard', 'C2- New')], '', 'roseville');
ok('Roseville wrong-site warning names only ROS', roseWrong.status === 'wrong-site' && roseWrong.warning === WRONG_ROS && !/RCO|Rancho/.test(roseWrong.warning));

const unknownWrong = helpers.wrongSiteTemplateWarning('');
ok('an unknown site keeps the generic wrong-site warning', unknownWrong === WRONG_EITHER);

const ranchoOk = helpers.assessCurrentCourseTemplates([row('RCO standard', 'C2- New')], '', 'rancho');
ok('a Rancho RCO course still proceeds', ranchoOk.status === 'ok' && ranchoOk.warning === '');

if (failed) {
    process.exitCode = 1;
    console.log(failed + ' failed');
} else {
    console.log('all passed');
}
