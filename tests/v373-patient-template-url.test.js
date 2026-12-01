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

ok('@version 3.73', /@version\s+3\.73\b/.test(src));
ok('no leftover 3.72', !/\b3\.72\b/.test(src));
ok('template save does not use alert', !src.includes('alert('));
ok('the direct post uses the patient check-templates url', src.includes('patientCheckTemplatesUrl()') && src.includes('planSer missing for '));

const applyStart = src.indexOf('async function commit(');
const applyEnd = src.indexOf('const resourceWatch', applyStart);
const commitSrc = applyStart >= 0 && applyEnd > applyStart ? src.slice(applyStart, applyEnd) : '';
ok('each dropdown is selected before Apply', commitSrc.indexOf('chooseOptionLikeUser') >= 0 && commitSrc.indexOf('selectedTemplateText') > commitSrc.indexOf('chooseOptionLikeUser') && commitSrc.indexOf('clickApplyUpdate') > commitSrc.indexOf('selectedTemplateText'));
ok('an OAK save is cancelled before Yes confirms it', commitSrc.indexOf('blockOakSave = true') >= 0 && commitSrc.indexOf('cancelTemplateDialog') > commitSrc.indexOf('blockOakSave = true') && commitSrc.indexOf('oakSaveBlocked') < commitSrc.indexOf('clickYesUpdate'));

const helpers = new Function(
    "let lastCheckTemplatesUrl = '';\n"
    + "let lastPatientRoot = '';\n"
    + "let manualPlanOrder = [];\n"
    + "let checkIdOrder = [];\n"
    + fn('normalizeText')
    + fn('knownTemplateName')
    + fn('templateFamilyShort')
    + fn('isUuid')
    + fn('templateNameForId')
    + fn('rememberPlan')
    + fn('planIdFromNode')
    + fn('rememberObservedUrl')
    + fn('patientCheckTemplatesUrl')
    + fn('rememberManualPlanOrder')
    + fn('planSerialsForDropdowns')
    + fn('buildCourseTemplateBody')
    + fn('formatPlanAssignments')
    + fn('learnIdsFromSelect')
    + fn('bodyHasOakTemplate')
    + fn('oakBlockedNote')
    + fn('safeRequestPath')
    + fn('entriesFromTemplatePost')
    + fn('savedVerdict')
    + "\nreturn { rememberObservedUrl, patientCheckTemplatesUrl, safeRequestPath, planIdFromNode, rememberPlan, planSerialsForDropdowns, buildCourseTemplateBody, rememberManualPlanOrder, learnIdsFromSelect, bodyHasOakTemplate, oakBlockedNote, entriesFromTemplatePost, savedVerdict };"
)();

ok('patient url helpers extract', typeof helpers.patientCheckTemplatesUrl === 'function' && typeof helpers.planSerialsForDropdowns === 'function');

helpers.rememberObservedUrl('https://chart.example/weekly-check/api/ncalradonc/check-templates');
ok('a check-templates url without the patient segment is not used', helpers.patientCheckTemplatesUrl() === '');

helpers.rememberObservedUrl('https://chart.example/weekly-check/api/ncalradonc/patient/synid');
const postUrl = helpers.patientCheckTemplatesUrl();
const masked = helpers.safeRequestPath(postUrl);
ok('the post url keeps the patient segment from the page request', postUrl === 'https://chart.example/weekly-check/api/ncalradonc/patient/synid/check-templates');
ok('the note masks the patient id', masked === '/weekly-check/api/ncalradonc/patient/:id/check-templates' && masked.indexOf('synid') < 0 && postUrl.indexOf('synid') > 0);

ok('a zero planSer is not a plan id', helpers.planIdFromNode({ planSer: 0, id: 22, templateName: 'ROS_Standard' }) === 22);
ok('a real planSer is kept', helpers.planIdFromNode({ planSer: 11, templateName: 'OAK_standard' }) === 11);
ok('a bare id is not treated as a plan', helpers.planIdFromNode({ id: 22 }) === 0);
ok('an id on a plan row is kept', helpers.planIdFromNode({ id: 22 }, 'plans') === 22);

helpers.rememberPlan(0, 'ROS_Standard', 1);
ok('planSer 0 is not posted for one dropdown', helpers.planSerialsForDropdowns(1, 1).missing === 'planSer missing for C1 #1');
helpers.rememberPlan(11, 'OAK_standard', 1);
ok('the second dropdown is named when its planSer is missing', helpers.planSerialsForDropdowns(1, 2).missing === 'planSer missing for C1 #2');
helpers.rememberPlan(22, 'OAK_standard', 1);
const resolved = helpers.planSerialsForDropdowns(1, 2);
ok('both current-course plans are kept in row order', resolved.missing === '' && resolved.plans.length === 2 && resolved.plans[0] === 11 && resolved.plans[1] === 22);
ok('a body is not built when a planSer is 0', helpers.buildCourseTemplateBody(ROS, [11, 0]) === null);
const body = helpers.buildCourseTemplateBody(ROS, resolved.plans);
ok('the body has one entry per plan and no zero planSer', Array.isArray(body) && body.length === 2 && body.every(row => row.planSer > 0 && row.templateId === ROS));

helpers.rememberPlan(33, 'OAK_standard', 1);
helpers.rememberManualPlanOrder(JSON.stringify([
    { planSer: 11, templateId: ROS },
    { planSer: 22, templateId: ROS }
]));
const manual = helpers.planSerialsForDropdowns(1, 2);
ok('an ambiguous row order uses the last manual save order', manual.missing === '' && manual.plans[0] === 11 && manual.plans[1] === 22);

helpers.learnIdsFromSelect({
    options: [
        { text: 'OAK_Standard', value: OAK },
        { text: 'ROS_Standard', value: ROS }
    ]
});
const oakBody = JSON.stringify([
    { planSer: 11, templateId: ROS },
    { planSer: 22, templateId: OAK }
]);
ok('an OAK template id is detected without printing it', helpers.bodyHasOakTemplate(oakBody) === true && helpers.bodyHasOakTemplate(oakBody).toString().indexOf(OAK) < 0);
ok('the cancel note names the OAK row', helpers.oakBlockedNote(oakBody, 1) === 'NOT saved: C1 #2 OAK. The dialog was cancelled.');

const saved = helpers.entriesFromTemplatePost(JSON.stringify([
    { planSer: 11, templateId: ROS },
    { planSer: 22, templateId: ROS }
]), 1);
const mixed = helpers.entriesFromTemplatePost(oakBody, 1);
ok('a verified save names every current-course row', helpers.savedVerdict(saved, 1, 'ROS') === 'Saved: C1 #1 ROS, C1 #2 ROS');
ok('a verified miss names the row that is still OAK', helpers.savedVerdict(mixed, 1, 'ROS') === 'NOT saved: C1 #2 OAK');

if (failed) {
    process.exitCode = 1;
    console.log(failed + ' failed');
} else {
    console.log('all passed');
}
