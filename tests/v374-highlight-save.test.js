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

ok('@version 3.75', /@version\s+3\.75\b/.test(src));
ok('no leftover 3.74', !/\b3\.74\b/.test(src));
ok('template save does not use alert', !src.includes('alert('));
ok('Apply and Yes are highlighted, not clicked by Q', src.includes('chartcheck-save-highlight') && src.includes('chartcheck-save-pulse') && src.includes("findElementByText('Yes, update')") && src.includes("item.textContent.trim() === 'Apply Check Templates Update'"));

const applyStart = src.indexOf('async function applyClickedTemplate(');
const applyEnd = src.indexOf('function oakTemplateWarning', applyStart);
const applySrc = src.slice(applyStart, applyEnd);
ok('Q selects every row and does not click Apply or Yes', applySrc.indexOf('clickExactTemplateOption') >= 0 && applySrc.indexOf('startSaveHighlight()') > applySrc.indexOf('clickExactTemplateOption') && applySrc.indexOf('clickApplyUpdate') < 0 && applySrc.indexOf('clickYesUpdate') < 0);
ok('the note stays within one line plus two small lines', applySrc.indexOf('.slice(0, 3)') > 0);

const helpers = new Function(
    "let highlightCourseNumber = null;\n"
    + "let highlightIntentFamily = '';\n"
    + fn('normalizeText')
    + fn('knownTemplateName')
    + fn('templateFamilyShort')
    + fn('isUuid')
    + fn('templateNameForId')
    + fn('learnIdsFromSelect')
    + fn('savedVerdict')
    + fn('isPatientCheckTemplatesPost')
    + fn('patientUrlFromCheckTemplates')
    + fn('planSersFromBody')
    + fn('collectPlanTemplates')
    + fn('matchSavedPlanRows')
    + fn('saveResultNote')
    + "\nreturn { isPatientCheckTemplatesPost, patientUrlFromCheckTemplates, planSersFromBody, collectPlanTemplates, matchSavedPlanRows, saveResultNote, learnIdsFromSelect, savedVerdict };"
)();

ok('read-back helpers extract', typeof helpers.matchSavedPlanRows === 'function' && typeof helpers.saveResultNote === 'function');

ok('a check-templates url without the patient segment is ignored', helpers.isPatientCheckTemplatesPost('POST', 'https://chart.example/weekly-check/api/ncalradonc/check-templates') === false);
ok('a patient check-templates POST is observed', helpers.isPatientCheckTemplatesPost('POST', 'https://chart.example/weekly-check/api/ncalradonc/patient/synid/check-templates') === true);
const patientUrl = helpers.patientUrlFromCheckTemplates('https://chart.example/weekly-check/api/ncalradonc/patient/synid/check-templates');
ok('the follow-up read uses the patient url and not the save url', patientUrl === 'https://chart.example/weekly-check/api/ncalradonc/patient/synid' && patientUrl.indexOf('check-templates') < 0);

const serials = helpers.planSersFromBody(JSON.stringify([
    { planSer: 0, templateId: OAK },
    { planSer: 11, templateId: ROS },
    { planSer: 22, templateId: OAK }
]));
ok('a zero planSer is ignored and the page order is kept', serials.length === 2 && serials[0] === 11 && serials[1] === 22);

helpers.learnIdsFromSelect({
    options: [
        { text: 'OAK_Standard', value: OAK },
        { text: 'ROS_Standard', value: ROS }
    ]
});
const savedText = JSON.stringify({
    courses: [
        { planSer: 11, templateName: 'ROS_Standard' },
        { planSer: 22, templateName: 'ROS_Standard' }
    ]
});
const mixedText = JSON.stringify({
    plans: [
        { planSer: 11, checkTemplate: 'ROS_Standard' },
        { planSer: 22, templateId: OAK }
    ]
});
const saved = helpers.matchSavedPlanRows(savedText, [11, 22], 1);
const mixed = helpers.matchSavedPlanRows(mixedText, [11, 22], 1);
ok('a matched read names both rows', helpers.saveResultNote(saved.entries, 1, 'ROS') === 'Saved: C1 #1 ROS, C1 #2 ROS');
ok('an OAK row is the not-saved line', helpers.saveResultNote(mixed.entries, 1, 'ROS') === 'NOT saved: C1 #2 OAK' && helpers.saveResultNote(mixed.entries, 1, 'ROS').indexOf('11') < 0 && helpers.saveResultNote(mixed.entries, 1, 'ROS').indexOf(OAK) < 0);
ok('an unreadable save says it was seen', helpers.matchSavedPlanRows('{"ok":true}', [11], 1).matched === false && helpers.saveResultNote([], 1, 'ROS') === 'save seen, read not matched');

if (failed) {
    process.exitCode = 1;
    console.log(failed + ' failed');
} else {
    console.log('all passed');
}
