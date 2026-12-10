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

ok('@version 3.81', /@version\s+3\.81\b/.test(src));
ok('no leftover 3.80', !/\b3\.80\b/.test(src));
ok('Q on Roseville asks for ROS_Standard', /function applyRosStandard\(\) \{\s*applyClickedTemplate\('ROS_Standard'\);/.test(src));
ok('template save does not use alert', !src.includes('alert('));
ok('Q does not write a template dropdown', (() => {
    const start = src.indexOf('async function applyClickedTemplate(');
    const end = src.indexOf('function oakTemplateWarning', start);
    const body = src.slice(start, end);
    return !/select\.value\s*=/.test(body) && !/selectedIndex\s*=/.test(body) && !/\.click\(/.test(body);
})());
ok('Q names the template to pick', src.includes("Pick ' + templateName + ': '"));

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
    + fn('textsMatchIntent')
    + fn('rowNeedsTemplate')
    + fn('rowsNeedingTemplate')
    + fn('guidePickNote')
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
    + "function markSaveHighlight() { S.marked = (S.marked || 0) + 1; }\n"
    + "function clearSaveHighlight() {}\n"
    + "function startSaveHighlight() { S.highlight = (S.highlight || 0) + 1; }\n"
    + "function activeGuideTemplate(name) { return name; }\n"
    + "let saveHighlightTimer = 0;\n"
    + "let saveHighlightYesSeen = false;\n"
    + "let guideRows = [];\n"
    + "let guideTemplateName = '';\n"
    + "let guideNoteText = '';\n"
    + "\nreturn { applyClickedTemplate, selectedTemplateText, setState(state) { S = state; } };"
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
ok('a displayed ROS row does not need another pick', helpers.selectedTemplateText(rose) === 'OAK_standard' && rose.valueWrites === 0);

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
    ok('Roseville Q names the OAK row and does not change the dropdown', shownResult === false && shownState.note === 'Pick ROS_Standard: C2 #1' && shownState.note.indexOf('RCO') < 0 && shownState.applyTries === 0 && shownState.yesTries === 0 && shownState.highlight === 1 && shownState.marked === 1 && shown.selectedIndex === 0 && shown.valueWrites === 0);

    const first = makeSelect(['OAK_standard', 'ROS_Standard'], 1);
    const second = makeSelect(['OAK_standard', 'ROS_Standard'], 0);
    const oakState = state({
        site: 'roseville',
        assessment: {
            current: [
                { select: first, courseName: 'C1- New' },
                { select: second, courseName: 'C1- New' }
            ]
        }
    });
    helpers.setState(oakState);
    const oakResult = await helpers.applyClickedTemplate('ROS_Standard');
    ok('only the OAK row is named for a manual pick', oakResult === false && oakState.note === 'Pick ROS_Standard: C1 #2' && oakState.marked === 1 && first.selectedIndex === 1 && second.selectedIndex === 0 && oakState.applyTries === 0 && oakState.note.indexOf('RCO') < 0);

    const rancho = makeSelect(['OAK_standard', 'RCO_Standard'], 0);
    const ranchoState = state({
        site: 'rancho',
        assessment: { current: [{ select: rancho, courseName: 'C3- New' }] }
    });
    helpers.setState(ranchoState);
    await helpers.applyClickedTemplate('RCO_Standard');
    ok('Rancho Q names RCO and does not mention the ROS template', ranchoState.note === 'Pick RCO_Standard: C3 #1' && ranchoState.note.indexOf('ROS template') < 0 && rancho.selectedIndex === 0 && ranchoState.yesTries === 0 && ranchoState.applyTries === 0);

    const saved = makeSelect(['OAK_standard', 'ROS_Standard'], 1);
    const savedState = state({
        site: 'roseville',
        assessment: { current: [{ select: saved, courseName: 'C2- New' }] }
    });
    helpers.setState(savedState);
    const savedResult = await helpers.applyClickedTemplate('ROS_Standard');
    ok('a row already on the target is not highlighted', savedResult === true && savedState.note === 'Highlighted Apply.' && savedState.highlight === 1 && !savedState.marked && saved.selectedIndex === 1 && savedState.yesTries === 0 && savedState.applyTries === 0);

    if (failed) {
        process.exitCode = 1;
        console.log(failed + ' failed');
    } else {
        console.log('all passed');
    }
})();
