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

ok('@version 3.76', /@version\s+3\.76\b/.test(src));
ok('no leftover 3.75', !/\b3\.75\b/.test(src));
ok('manual Q highlights rows and does not click Apply', (() => {
    const start = src.indexOf('async function applyClickedTemplate(');
    const end = src.indexOf('function oakTemplateWarning', start);
    const body = src.slice(start, end);
    return body.indexOf('rowsNeedingTemplate(rows, templateName)') > 0 && body.indexOf('guidePickNote(') > 0 && body.indexOf('startSaveHighlight()') > 0 && body.indexOf('.click(') < 0 && body.indexOf('clickApplyUpdate') < 0;
})());
ok('Q does not assign a dropdown value', !/function writeTemplateOption\(/.test(src) && !/function clickExactTemplateOption\(/.test(src));

const helpers = new Function(
    fn('normalizeText')
    + fn('templateIntent')
    + fn('optionTextOf')
    + fn('optionMatchesIntent')
    + fn('templateOptionNames')
    + fn('findTemplateOption')
    + fn('templateChoiceWarning')
    + fn('templateMismatchWarning')
    + fn('selectedTemplateText')
    + fn('isOakTemplateDefault')
    + fn('rowNeedsTemplate')
    + fn('guidePickNote')
    + fn('textsMatchIntent')
    + '\nreturn { rowNeedsTemplate, guidePickNote, templateChoiceWarning, templateMismatchWarning, textsMatchIntent, selectedTemplateText, findTemplateOption };'
)();

ok('read-back helpers extract', typeof helpers.rowNeedsTemplate === 'function' && typeof helpers.guidePickNote === 'function');

function makeSelect(texts, selected, onChange) {
    const options = texts.map(text => ({ text: text, value: '' }));
    const select = {
        options: options,
        selectedIndex: selected,
        valueWrites: 0,
        dispatchEvent() {
            if (onChange) onChange(select);
            return true;
        }
    };
    Object.defineProperty(select, 'value', {
        get() { return ''; },
        set() { select.valueWrites++; }
    });
    return select;
}

ok('an OAK row needs RCO_Standard and a matching RCO row does not', helpers.rowNeedsTemplate('OAK_standard', 'RCO_Standard') === true && helpers.rowNeedsTemplate('RCO_Standard (new)', 'RCO_Standard') === false && helpers.rowNeedsTemplate('RCO Standard', 'RCO_Standard') === false);
ok('the pick note names the template and the rows', helpers.guidePickNote('ROS_Standard', ['C1 #1', 'C1 #2']) === 'Pick ROS_Standard: C1 #1, C1 #2');
ok('W still needs a row that is not the SBRT template', helpers.rowNeedsTemplate('ROS_Standard', 'ROS_SBRT/SRS') === true && helpers.rowNeedsTemplate('ROS_SBRT/SRS', 'ROS_SBRT/SRS') === false);

const none = makeSelect(['OAK_standard', 'ROS_Standard'], 0);
ok('the warning lists template option names and nothing else', helpers.templateChoiceWarning([none]) === 'No matching template option. Nothing was changed. Choices: OAK_standard, ROS_Standard');
ok('a row still showing OAK still needs the template', helpers.rowNeedsTemplate('OAK_standard', 'RCO_Standard') === true);
ok('OAK is not an acceptable read-back for RCO Standard', helpers.textsMatchIntent(['OAK_standard'], 'RCO_Standard') === false);
ok('the mismatch warning names the OAK template', helpers.templateMismatchWarning('OAK_standard') === 'The check template is OAK_standard, not the chosen template.');
ok('a settled RCO option passes the read-back', helpers.textsMatchIntent(['RCO_Standard (new)'], 'RCO_Standard') === true);
ok('OAK is never a Standard match', helpers.findTemplateOption(makeSelect(['OAK_standard', 'OAK_RCO_Standard'], 0), 'RCO_Standard') == null);

if (failed) {
    process.exitCode = 1;
    console.log(failed + ' failed');
} else {
    console.log('all passed');
}
