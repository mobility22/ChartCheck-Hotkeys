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

const ROS = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const OAK = '11111111-2222-4333-8444-555555555555';

ok('@version 3.76', /@version\s+3\.76\b/.test(src));
ok('no leftover 3.75', !/\b3\.75\b/.test(src));
ok('Q does not post the save itself', /async function postCurrentCourseTemplates\(\) \{\s*return \{ ok: false/.test(src) && !/async function applyClickedTemplate\([\s\S]*?postCurrentCourseTemplates\(/.test(src));
ok('the page save is no longer aborted before Yes', !/function installTemplateBodyHook\([\s\S]*?shouldBlockOakSave\(/.test(src));

const helpers = new Function(
    fn('normalizeText')
    + fn('looseLabelKey')
    + fn('courseIdToken')
    + fn('courseSerial')
    + fn('knownTemplateName')
    + fn('templateFamilyShort')
    + fn('isUuid')
    + fn('templateNameForId')
    + fn('rememberPlan')
    + fn('formatPlanAssignments')
    + fn('learnIdsFromSelect')
    + fn('templateIntent')
    + fn('optionTextOf')
    + fn('optionMatchesIntent')
    + fn('isOakTemplateDefault')
    + fn('targetTemplateId')
    + fn('plansForCourse')
    + '\nreturn { formatPlanAssignments, learnIdsFromSelect, targetTemplateId, plansForCourse, rememberPlan, templateNameForId, isUuid };'
)();

ok('plan post helpers extract', typeof helpers.formatPlanAssignments === 'function');

helpers.learnIdsFromSelect({
    options: [
        { text: 'OAK_standard', value: OAK },
        { text: 'ROS_Standard', value: ROS }
    ]
});
const shown = helpers.formatPlanAssignments(JSON.stringify([
    { planSer: 1, templateId: ROS, patientName: 'Should Not Appear' },
    { planSer: 2, templateId: OAK }
]));
ok('a save lists the row and the template name', shown === '[#1 ROS_Standard, #2 OAK_standard]');
ok('the note does not print the template uuid or the patient string', shown.indexOf(ROS) < 0 && shown.indexOf(OAK) < 0 && shown.indexOf('Should') < 0 && shown.indexOf('planSer 1') < 0);
ok('an unknown template id is uuid?', helpers.formatPlanAssignments(JSON.stringify([
    { planSer: 9, templateId: '99999999-8888-4777-8666-555555555555' }
])) === '[#1 uuid?]');

const select = {
    options: [
        { text: 'OAK_standard', value: OAK },
        { text: 'ROS_Standard', value: ROS }
    ]
};
ok('Q takes the ROS_Standard uuid from the dropdown value', helpers.targetTemplateId('ROS_Standard', [select]) === ROS);
helpers.rememberPlan(1, 'OAK_standard', 1);
helpers.rememberPlan(2, 'OAK_standard', 1);
helpers.rememberPlan(8, 'OAK_standard', 2);
const plans = helpers.plansForCourse(1);
ok('only the current course plans are posted', plans.length === 2 && plans[0].planSer === 1 && plans[1].planSer === 2);

if (failed) {
    process.exitCode = 1;
    console.log(failed + ' failed');
} else {
    console.log('all passed');
}
