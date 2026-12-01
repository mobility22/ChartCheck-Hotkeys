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

ok('@version 3.75', /@version\s+3\.75\b/.test(src));
ok('no leftover 3.74', !/\b3\.74\b/.test(src));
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
    + "function controlModelStale() { return S.stale === true; }\n"
    + "function chooseOptionLikeUser(select, index) { return writeTemplateOption(select, index); }\n"
    + "function loadTemplateSkeleton() { return null; }\n"
    + "function replayLearnedSave() { return Promise.resolve(null); }\n"
    + "function postCurrentCourseTemplates() { return Promise.resolve(null); }\n"
    + "function watchPageResources() { return { seen(){ return S.resources || []; }, stop(){ return S.resources || []; } }; }\n"
    + "function hookScopeName() { return 'sandbox'; }\n"
    + "function describeControl(el) { return el ? 'stub' : 'none'; }\n"
    + "function clickRecord() { return { apply: null, yes: null }; }\n"
    + "function findElementByText() { return null; }\n"
    + "function templateFamilyShort(value) { const text = String(value || ''); if (/^OAK/i.test(text)) return 'OAK'; if (/^ROS/i.test(text)) return 'ROS'; if (/^RCO/i.test(text)) return 'RCO'; return ''; }\n"
    + "function orderedCurrentRows() { const assessment = readCurrentCourseAssessment(); return ((assessment && assessment.current) || []).filter(item => item && item.select); }\n"
    + "function clickExactTemplateOption(select, templateName) { const options = Array.from(select.options || []); const index = options.findIndex(option => String(option.text) === templateName); if (index < 0) return false; if (typeof options[index].click === 'function') options[index].click(); return selectedTemplateText(select) === templateName; }\n"
    + "function templateRowRegistered(select, templateName) { if (S.stale === true) return false; return selectedTemplateText(select) === templateName; }\n"
    + "function markSaveHighlight() { S.marked = (S.marked || 0) + 1; }\n"
    + "function clearSaveHighlight() {}\n"
    + "function startSaveHighlight() { S.highlight = (S.highlight || 0) + 1; }\n"
    + "let highlightCourseNumber = null;\n"
    + "let highlightIntentFamily = '';\n"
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
        option.click = function () {
            options.forEach((item, itemIndex) => { item.selected = itemIndex === index; });
            select.selectedIndex = index;
        };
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
    ok('Roseville Q selects ROS, highlights Apply, and does not click it', shownResult === true && shownState.note.indexOf('Highlighted Apply. C2 #1 ROS') === 0 && shownState.note.indexOf('RCO') < 0 && shownState.applyTries === 0 && shownState.yesTries === 0 && shownState.highlight === 1 && shown.selectedIndex === 1 && shown.valueWrites === 0);

    const oakState = state({
        site: 'roseville',
        stale: true,
        assessment: {
            current: [
                { select: makeSelect(['OAK_standard', 'ROS_Standard'], 0), courseName: 'C1- New' },
                { select: makeSelect(['OAK_standard', 'ROS_Standard'], 0), courseName: 'C1- New' }
            ]
        }
    });
    helpers.setState(oakState);
    const oakResult = await helpers.applyClickedTemplate('ROS_Standard');
    ok('a row that stays OAK is left for a manual pick', oakResult === false && oakState.note.indexOf('Pick C1 #2 by hand') > 0 && oakState.note.indexOf('Highlighted Apply.') > 0 && oakState.marked > 0 && oakState.applyTries === 0 && oakState.yesTries === 0 && oakState.note.indexOf('RCO') < 0);

    const rancho = makeSelect(['OAK_standard', 'RCO_Standard'], 0);
    const ranchoState = state({
        site: 'rancho',
        assessment: { current: [{ select: rancho, courseName: 'C3- New' }] }
    });
    helpers.setState(ranchoState);
    await helpers.applyClickedTemplate('RCO_Standard');
    ok('Rancho Q highlights RCO and does not mention the ROS template', ranchoState.note.indexOf('Highlighted Apply. C3 #1 RCO') === 0 && ranchoState.note.indexOf('ROS template') < 0 && ranchoState.yesTries === 0 && ranchoState.applyTries === 0);

    const saved = makeSelect(['OAK_standard', 'ROS_Standard'], 0);
    const savedState = state({
        site: 'roseville',
        assessment: { current: [{ select: saved, courseName: 'C2- New' }] }
    });
    helpers.setState(savedState);
    const savedResult = await helpers.applyClickedTemplate('ROS_Standard');
    ok('a ready Roseville row is highlighted once and not clicked through', savedResult === true && savedState.note.indexOf('Highlighted Apply. C2 #1 ROS') === 0 && savedState.highlight === 1 && savedState.yesTries === 0 && savedState.applyTries === 0);

    if (failed) {
        process.exitCode = 1;
        console.log(failed + ' failed');
    } else {
        console.log('all passed');
    }
})();
