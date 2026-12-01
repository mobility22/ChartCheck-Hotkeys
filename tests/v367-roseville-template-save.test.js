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

ok('@version 3.67', /@version\s+3\.67\b/.test(src));
ok('no leftover 3.66', !/\b3\.66\b/.test(src));
ok('Q on Roseville asks for ROS_Standard', /function applyRosStandard\(\) \{\s*applyClickedTemplate\('ROS_Standard'\);/.test(src));
ok('template save does not use alert or select.value', !src.includes('alert(') && !src.split('\n').some(line => /select\.value\s*=(?!=)/.test(line)));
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
    + "function currentTemplateTexts() { return S.reads.length ? S.reads.shift() : []; }\n"
    + "function clickButtonByText() { S.applyTries++; return S.apply === true; }\n"
    + "function clickYesUpdate() { S.yesTries++; return Promise.resolve(S.yes === true); }\n"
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
    + fn('joinTemplateTexts')
    + fn('templateSaveDiagnostic')
    + fn('templateStillOakWarning')
    + fn('readingsIncludeOak')
    + fn('templateMismatchWarning')
    + fn('patientSiteSafe')
    + fn('clickApplyUpdate')
    + fn('applyClickedTemplate')
    + "\nreturn { applyClickedTemplate, writeTemplateOption, selectedTemplateText, setState(state) { S = state; } };"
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
        assessment: null
    }, extra || {});
}

(async () => {
    const shown = makeSelect(['OAK_standard', 'ROS_Standard'], 0);
    const shownState = state({
        site: 'roseville',
        apply: false,
        yes: false,
        reads: [['ROS_Standard'], ['ROS_Standard'], ['ROS_Standard']],
        assessment: { current: [{ select: shown }] }
    });
    helpers.setState(shownState);
    const shownResult = await helpers.applyClickedTemplate('ROS_Standard');
    ok('Roseville Q that only changes the dropdown is not confirmed saved', shownResult === false && shownState.note.indexOf('Template shown but not confirmed saved.') === 0 && shownState.note.indexOf('Set ROS_Standard') > 0 && shownState.note.indexOf('Read 0s ROS_Standard') > 0 && shownState.note.indexOf('1s ROS_Standard') > 0 && shownState.note.indexOf('3s ROS_Standard') > 0 && shownState.note.indexOf('Apply not clicked') > 0 && shownState.note.indexOf('Yes not clicked') > 0 && shownState.note.indexOf('RCO') < 0 && shown.selectedIndex === 1 && shown.valueWrites === 0);

    const reverted = makeSelect(['OAK_standard', 'ROS_Standard'], 0);
    const revertedState = state({
        site: 'roseville',
        apply: true,
        yes: true,
        reads: [['ROS_Standard'], ['ROS_Standard'], ['OAK_standard']],
        assessment: { current: [{ select: reverted }] }
    });
    helpers.setState(revertedState);
    const revertedResult = await helpers.applyClickedTemplate('ROS_Standard');
    ok('Roseville Q that reads OAK again says to use ROS and that it was not saved', revertedResult === false && revertedState.note.indexOf('The check template is still OAK. Change it to the ROS template. It was not saved.') === 0 && revertedState.note.indexOf('3s OAK_standard') > 0 && revertedState.note.indexOf('RCO') < 0);

    const rancho = makeSelect(['OAK_standard', 'RCO_Standard'], 0);
    const ranchoState = state({
        site: 'rancho',
        apply: true,
        yes: true,
        reads: [['RCO_Standard'], ['RCO_Standard'], ['OAK_standard']],
        assessment: { current: [{ select: rancho }] }
    });
    helpers.setState(ranchoState);
    await helpers.applyClickedTemplate('RCO_Standard');
    ok('Rancho revert names RCO and does not name ROS', ranchoState.note.indexOf('Change it to the RCO template.') === 0 || (ranchoState.note.indexOf('Change it to the RCO template.') > 0 && ranchoState.note.indexOf('ROS template') < 0));

    const saved = makeSelect(['OAK_standard', 'ROS_Standard'], 0);
    const savedState = state({
        site: 'roseville',
        apply: true,
        yes: true,
        reads: [['ROS_Standard'], ['ROS_Standard'], ['ROS_Standard']],
        assessment: { current: [{ select: saved }] }
    });
    helpers.setState(savedState);
    const savedResult = await helpers.applyClickedTemplate('ROS_Standard');
    ok('Apply and Yes still say the saved record was not reloaded', savedResult === true && savedState.note.indexOf('Template shown but not confirmed saved.') === 0 && savedState.note.indexOf('Apply clicked') > 0 && savedState.note.indexOf('Yes clicked') > 0 && savedState.yesTries === 1);

    if (failed) {
        process.exitCode = 1;
        console.log(failed + ' failed');
    } else {
        console.log('all passed');
    }
})();
