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

ok('@version 3.73', /@version\s+3\.73\b/.test(src));
ok('no leftover 3.72', !/\b3\.72\b/.test(src));
ok('Q on Roseville asks for ROS_Standard', /function applyRosStandard\(\) \{\s*applyClickedTemplate\('ROS_Standard'\);/.test(src));
ok('template save does not use alert', !src.includes('alert('));
ok('the first template write does not assign select.value', (() => {
    const start = src.indexOf('function writeTemplateOption(');
    const end = src.indexOf('function optionValueIsUnique(');
    return start >= 0 && end > start && !/select\.value\s*=/.test(src.slice(start, end));
})());
ok('a matching dropdown is not treated as a saved record', src.includes('Template shown but not confirmed saved.'));

const helpers = new Function(
    "const TEMPLATE_MISMATCH_WARNING = 'The check template did not switch to the chosen template. It was not applied.';\n"
    + "const TEMPLATE_NOT_CONFIRMED_WARNING = 'Template shown but not confirmed saved.';\n"
    + "const TEMPLATE_NOT_LOADED_WARNING = 'Template not loaded. The current course check template did not appear. Review is stopped.';\n"
    + "const TEMPLATE_READ_MS = 1000;\n"
    + "const TEMPLATE_PERSIST_MS = 3000;\n"
    + "let S = {};\n"
    + "function readCurrentCourseAssessment() { return S.assessment; }\n"
    + "function setReviewNote(text) { S.note = text; }\n"
    + "function sleep() { S.sleeps++; return Promise.resolve(); }\n"
    + "function currentTemplateRows() { return S.reads.length ? S.reads.shift() : []; }\n"
    + "function clickApplyUpdate() { S.applyTries++; return Promise.resolve(S.apply === true); }\n"
    + "function clickYesUpdate() { S.yesTries++; return Promise.resolve(S.yes === true); }\n"
    + "function createSaveWatcher() { return { install(){}, restore(){}, writes(){ return S.writes || []; }, gets(){ return S.gets || []; }, pending(){ return false; }, fetchSaved(){ return Promise.resolve(S.savedBody || ''); } }; }\n"
    + "function waitForSaveIdle() { return Promise.resolve(); }\n"
    + "function waitForYesDialogToClose() { return Promise.resolve(true); }\n"
    + "function readSavedTemplate() { return Promise.resolve(S.savedToken || ''); }\n"
    + "function detectPatientSite() { return S.site; }\n"
    + fn('normalizeText')
    + fn('templateIntent')
    + fn('optionTextOf')
    + fn('optionMatchesIntent')
    + fn('findTemplateOption')
    + fn('selectedTemplateText')
    + fn('fireSelectEvent')
    + fn('writeTemplateOption')
    + fn('textsMatchIntent')
    + fn('isOakTemplateDefault')
    + fn('readingsIncludeOak')
    + fn('templateStillOakWarning')
    + fn('templateMismatchWarning')
    + fn('patientSiteSafe')
    + fn('looseLabelKey')
    + fn('courseIdToken')
    + fn('courseSerial')
    + fn('courseNoteLabel')
    + fn('formatCourseReadings')
    + fn('templateSaveDiagnostic')
    + fn('safeRequestPath')
    + fn('formatSaveReport')
    + fn('formatResourceReport')
    + fn('hookScopeName')
    + fn('describeControl')
    + fn('clickRecord')
    + fn('optionValueIsUnique')
    + fn('writeTemplateOptionRobust')
    + fn('applyClickedTemplate')
    + "\nfunction currentTemplateRows() { return S.reads.length ? S.reads.shift() : []; }\n"
    + "function clickApplyUpdate() { S.applyTries++; return Promise.resolve(S.apply === true); }\n"
    + "function clickYesUpdate() { S.yesTries++; return Promise.resolve(S.yes === true); }\n"
    + "function createSaveWatcher() { return { install(){}, restore(){}, writes(){ return S.writes || []; }, gets(){ return S.gets || []; }, pending(){ return false; }, fetchSaved(){ return Promise.resolve(S.savedBody || ''); } }; }\n"
    + "function waitForSaveIdle() { return Promise.resolve(); }\n"
    + "function waitForYesDialogToClose() { return Promise.resolve(true); }\n"
    + "function readSavedTemplate() { return Promise.resolve(S.savedToken || ''); }\n"
    + "function readSavedEntries() { return Promise.resolve(S.savedEntries || []); }\n"
    + "function savedVerdict() { return S.verdict || ''; }\n"
    + "function formatPostCompare() { return S.postCompare || ''; }\n"
    + "function scriptPostIsStale() { return false; }\n"
    + "function highestCourseNumber() { return null; }\n"
    + "function controlModelStale() { return false; }\n"
    + "function chooseOptionLikeUser(select, index) { return writeTemplateOption(select, index); }\n"
    + "function loadTemplateSkeleton() { return null; }\n"
    + "function replayLearnedSave() { return Promise.resolve(null); }\n"
    + "function postCurrentCourseTemplates() { return Promise.resolve(null); }\n"
    + "function watchPageResources() { return { seen(){ return S.resources || []; }, stop(){ return S.resources || []; } }; }\n"
    + "function hookScopeName() { return 'sandbox'; }\n"
    + "function describeControl(el) { return el ? 'stub' : 'none'; }\n"
    + "function clickRecord() { return { apply: null, yes: null }; }\n"
    + "function findElementByText() { return null; }\n"
    + "let blockOakSave = false;\n"
    + "let oakSaveBlocked = false;\n"
    + "let oakSaveBlockedText = '';\n"
    + "\nreturn { applyClickedTemplate, writeTemplateOption, writeTemplateOptionRobust, selectedTemplateText, setState(state) { S = state; } };"
)();

ok('roseville save helpers extract', typeof helpers.applyClickedTemplate === 'function');

function makeSelect(texts, selected) {
    const options = texts.map(text => ({ text: text, value: '', selected: false }));
    const select = {
        options: options,
        selectedIndex: selected,
        valueWrites: 0,
        events: [],
        dispatchEvent(event) {
            select.events.push(event && event.type);
            return true;
        }
    };
    Object.defineProperty(select, 'value', {
        get() { return ''; },
        set() { select.valueWrites++; }
    });
    options.forEach((option, index) => {
        option.selected = index === selected;
    });
    return select;
}

const rose = makeSelect(['OAK_standard', 'ROS_Standard'], 0);
ok('Roseville Q sets ROS_Standard and fires input and change', helpers.writeTemplateOption(rose, 1) === 'ROS_Standard' && rose.selectedIndex === 1 && rose.valueWrites === 0 && rose.events.indexOf('input') >= 0 && rose.events.indexOf('change') > rose.events.indexOf('input'));

function reading(text) {
    return [{ text: text, course: 'C2- New' }];
}

function state(extra) {
    return Object.assign({
        note: '',
        sleeps: 0,
        applyTries: 0,
        yesTries: 0,
        apply: false,
        yes: false,
        site: 'roseville',
        reads: [],
        writes: [],
        gets: [],
        savedToken: '',
        assessment: null
    }, extra || {});
}

(async () => {
    const shown = makeSelect(['OAK_standard', 'ROS_Standard'], 0);
    const shownState = state({
        site: 'roseville',
        apply: false,
        yes: false,
        reads: [reading('ROS_Standard'), reading('ROS_Standard'), reading('ROS_Standard')],
        assessment: { current: [{ select: shown, courseName: 'C2- New' }] }
    });
    helpers.setState(shownState);
    const shownResult = await helpers.applyClickedTemplate('ROS_Standard');
    ok('Roseville Q with no save request is not confirmed and names the current course', shownResult === false && shownState.note.indexOf('Template shown but not confirmed saved.') === 0 && shownState.note.indexOf('Set C2 #1 ROS_Standard') > 0 && shownState.note.indexOf('Read 0s C2 #1 ROS_Standard') > 0 && shownState.note.indexOf('No save request was sent') > 0 && shownState.note.indexOf('Attempt 2') > 0 && shownState.applyTries === 2 && shownState.note.indexOf('RCO') < 0 && shown.selectedIndex === 1 && shown.valueWrites === 0);

    const reverted = makeSelect(['OAK_standard', 'ROS_Standard'], 0);
    const revertedState = state({
        site: 'roseville',
        apply: true,
        yes: true,
        writes: [{ method: 'POST', path: '/check-templates', status: 200, ms: 400, done: true }],
        reads: [reading('ROS_Standard'), reading('ROS_Standard'), reading('OAK_standard')],
        assessment: { current: [{ select: reverted, courseName: 'C2- New' }] }
    });
    helpers.setState(revertedState);
    const revertedResult = await helpers.applyClickedTemplate('ROS_Standard');
    ok('Roseville Q that reads OAK again says to use ROS and reports the save', revertedResult === false && revertedState.note.indexOf('The check template is still OAK. Change it to the ROS template. It was not saved.') === 0 && revertedState.note.indexOf('3s C2 #1 OAK_standard') > 0 && revertedState.note.indexOf('Save sent: POST /check-templates 200 in 0.4 s') > 0 && revertedState.note.indexOf('RCO') < 0 && revertedState.applyTries === 1);

    const rancho = makeSelect(['OAK_standard', 'RCO_Standard'], 0);
    const ranchoState = state({
        site: 'rancho',
        apply: true,
        yes: true,
        writes: [{ method: 'POST', path: '/check-templates', status: 500, ms: 100, done: true }],
        reads: [[{ text: 'RCO_Standard', course: 'C3- New' }], [{ text: 'RCO_Standard', course: 'C3- New' }], [{ text: 'OAK_standard', course: 'C3- New' }]],
        assessment: { current: [{ select: rancho, courseName: 'C3- New' }] }
    });
    helpers.setState(ranchoState);
    await helpers.applyClickedTemplate('RCO_Standard');
    ok('Rancho revert names RCO and a failed save', ranchoState.note.indexOf('Change it to the RCO template.') > 0 && ranchoState.note.indexOf('ROS template') < 0 && ranchoState.note.indexOf('Save failed: POST /check-templates 500') > 0 && ranchoState.note.indexOf('C3 #1') > 0);

    const saved = makeSelect(['OAK_standard', 'ROS_Standard'], 0);
    const savedState = state({
        site: 'roseville',
        apply: true,
        yes: true,
        savedToken: 'ROS',
        writes: [{ method: 'POST', path: '/check-templates', status: 200, ms: 400, done: true }],
        reads: [reading('ROS_Standard'), reading('ROS_Standard'), reading('ROS_Standard')],
        assessment: { current: [{ select: saved, courseName: 'C2- New' }] }
    });
    helpers.setState(savedState);
    const savedResult = await helpers.applyClickedTemplate('ROS_Standard');
    ok('a clicked save still says to recheck and reports ROS from the saved read', savedResult === true && savedState.note.indexOf('Template shown but not confirmed saved.') === 0 && savedState.note.indexOf('Apply clicked') > 0 && savedState.note.indexOf('Yes clicked') > 0 && savedState.note.indexOf('Saved read: ROS') > 0 && savedState.yesTries === 1 && savedState.applyTries === 1);

    if (failed) {
        process.exitCode = 1;
        console.log(failed + ' failed');
    } else {
        console.log('all passed');
    }
})();
