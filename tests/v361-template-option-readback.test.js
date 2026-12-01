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

ok('@version 3.75', /@version\s+3\.75\b/.test(src));
ok('no leftover 3.74', !/\b3\.74\b/.test(src));
ok('manual Q clicks each exact option, waits, and does not click Apply', /async function applyClickedTemplate\([\s\S]*?orderedCurrentRows\(\)[\s\S]*?clickExactTemplateOption\([\s\S]*?sleep\(500\)[\s\S]*?startSaveHighlight\(\)/.test(src) && !/async function applyClickedTemplate\([\s\S]*?clickApplyUpdate\(/.test(src) && !/async function applyClickedTemplate\([\s\S]*?clickYesUpdate\(/.test(src));
ok('manual selection leaves select.value to the retry', (() => {
    const start = src.indexOf('function writeTemplateOption(');
    const end = src.indexOf('function optionValueIsUnique(');
    const robust = src.indexOf('function writeTemplateOptionRobust(');
    return start >= 0 && end > start && robust > end && !/select\.value\s*=/.test(src.slice(start, end)) && /optionValueIsUnique\(select, index\)/.test(src.slice(robust, robust + 600));
})());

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
    + fn('fireSelectEvent')
    + fn('writeTemplateOption')
    + fn('selectExactTemplateOption')
    + fn('textsMatchIntent')
    + '\nreturn { selectExactTemplateOption, templateChoiceWarning, templateMismatchWarning, textsMatchIntent, selectedTemplateText, findTemplateOption };'
)();

ok('read-back helpers extract', typeof helpers.selectExactTemplateOption === 'function');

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

const variant = makeSelect(['OAK_standard', 'ROS_Standard', 'RCO_Standard (new)'], 0);
ok('Shift+Q selects RCO_Standard (new) instead of the first OAK option', helpers.selectExactTemplateOption(variant, 'RCO_Standard') === true && helpers.selectedTemplateText(variant) === 'RCO_Standard (new)' && variant.selectedIndex === 2 && variant.valueWrites === 0);

const spaced = makeSelect(['OAK_standard', 'RCO Standard'], 0);
ok('RCO Standard with a space matches the RCO Standard button', helpers.selectExactTemplateOption(spaced, 'RCO_Standard') === true && helpers.selectedTemplateText(spaced) === 'RCO Standard');

const srs = makeSelect(['OAK_standard', 'ROS_SBRT/SRS'], 0);
ok('W matches ROS_SBRT/SRS', helpers.selectExactTemplateOption(srs, 'ROS_SBRT/SRS') === true && srs.selectedIndex === 1);

const none = makeSelect(['OAK_standard', 'ROS_Standard'], 0);
ok('Shift+Q with no RCO option changes nothing', helpers.selectExactTemplateOption(none, 'RCO_Standard') === false && none.selectedIndex === 0 && helpers.selectedTemplateText(none) === 'OAK_standard');
ok('the warning lists template option names and nothing else', helpers.templateChoiceWarning([none]) === 'No matching template option. Nothing was changed. Choices: OAK_standard, ROS_Standard');

const reset = makeSelect(['OAK_standard', 'RCO_Standard'], 0, function (select) {
    select.selectedIndex = 0;
});
ok('a page reset to OAK after change is not treated as success', helpers.selectExactTemplateOption(reset, 'RCO_Standard') === false && helpers.selectedTemplateText(reset) === 'OAK_standard');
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
