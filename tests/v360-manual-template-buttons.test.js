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

ok('@version 3.71', /@version\s+3\.71\b/.test(src));
ok('no leftover 3.70', !/\b3\.70\b/.test(src));
ok('Q selects ROS_Standard', /function applyRosStandard\(\) \{\s*applyClickedTemplate\('ROS_Standard'\);/.test(src));
ok('W selects ROS_SBRT/SRS', /function applyRosSbrt\(\) \{\s*applyClickedTemplate\('ROS_SBRT\/SRS'\);/.test(src));
ok('Shift+Q selects RCO_Standard', /function applyRcoStandard\(\) \{\s*applyClickedTemplate\('RCO_Standard'\);/.test(src));
ok('Shift+W selects RCO_SBRT', /function applyRcoSbrt\(\) \{\s*applyClickedTemplate\('RCO_SBRT'\);/.test(src));
ok('manual click is the only template writer', src.includes('function selectExactTemplateOption(') && !src.includes('chosenCheckTemplate') && !src.includes('maybeReapplyChosenTemplate'));

const helpers = new Function(
    "const VALID_CHECK_TEMPLATES = ['ROS_Standard', 'ROS_SBRT/SRS', 'RCO_Standard', 'RCO_SBRT'];\n"
    + 'const OAK_TEMPLATE_WARNING = "oak";\n'
    + 'const BLANK_TEMPLATE_WARNING = "blank";\n'
    + 'const TEMPLATE_NOT_LOADED_WARNING = "not-loaded";\n'
    + 'const TEMPLATE_UNVERIFIED_WARNING = "unverified";\n'
    + fn('normalizeText')
    + fn('looseLabelKey')
    + fn('courseIdToken')
    + fn('isValidSiteTemplate')
    + fn('isOakTemplateDefault')
    + fn('templateFamily')
    + fn('selectedTemplateText')
    + fn('templateIntent')
    + fn('optionTextOf')
    + fn('optionMatchesIntent')
    + fn('findTemplateOption')
    + fn('fireSelectEvent')
    + fn('writeTemplateOption')
    + fn('courseGroupKey')
    + fn('currentCourseCandidates')
    + fn('preferredTemplatePool')
    + fn('courseSerial')
    + fn('newestCourseGroup')
    + fn('fractionCourseKeyFromRows')
    + fn('oakTemplateWarning')
    + fn('blankTemplateWarning')
    + fn('wrongSiteTemplateWarning')
    + fn('assessCurrentCourseTemplates')
    + fn('chooseCurrentCourseTemplates')
    + fn('selectExactTemplateOption')
    + '\nreturn { chooseCurrentCourseTemplates, selectExactTemplateOption, selectedTemplateText };'
)();

ok('choice helpers extract', typeof helpers.chooseCurrentCourseTemplates === 'function' && typeof helpers.selectExactTemplateOption === 'function');

function item(text, extra) {
    return Object.assign({
        text: text,
        courseName: '',
        visible: true,
        labeled: true,
        order: 0
    }, extra || {});
}

const single = helpers.chooseCurrentCourseTemplates([
    item('ROS_Standard', { visible: false, labeled: false, order: 0 })
], '');
ok('one loaded dropdown is current even without a measured box or label', single.status === 'ok' && single.current.length === 1 && single.current[0].text === 'ROS_Standard');

const shadow = helpers.chooseCurrentCourseTemplates([
    item('RCO_SBRT', { visible: false, labeled: false, order: 0 })
], '');
ok('a shadow-only RCO dropdown lets review proceed', shadow.status === 'ok');

const labeledLater = helpers.chooseCurrentCourseTemplates([
    item('ROS_SBRT/SRS', { visible: true, labeled: true, courseName: 'C2-Beta', order: 0 })
], '');
ok('a label that is present treats that dropdown as current', labeledLater.status === 'ok');

const several = helpers.chooseCurrentCourseTemplates([
    item('OAK_Standard', { courseName: 'C1- Alpha', order: 0 }),
    item('ROS_Standard', { courseName: 'C2-Beta', order: 1 })
], 'C2-Beta');
ok('fraction match keeps the current ROS course and ignores older OAK', several.status === 'ok' && several.current.length === 1 && several.current[0].text === 'ROS_Standard');

const top = helpers.chooseCurrentCourseTemplates([
    item('RCO_Standard', { courseName: 'C1- Alpha', order: 0 }),
    item('ROS_Standard', { courseName: 'C2-Beta', order: 5 })
], '');
ok('the newer course is current even when the older course is first', top.status === 'ok' && top.current.length === 1 && top.current[0].courseName === 'C2-Beta');

const ambiguous = helpers.chooseCurrentCourseTemplates([
    item('ROS_Standard', { courseName: 'C1- Alpha' }),
    item('RCO_Standard', { courseName: 'C2-Beta' })
], 'C9- Missing');
ok('a fraction name that matches neither course still uses the newer course', ambiguous.status === 'ok' && ambiguous.current.length === 1 && ambiguous.current[0].text === 'RCO_Standard');

const missing = helpers.chooseCurrentCourseTemplates([], '');
ok('a genuinely missing dropdown is not loaded', missing.status === 'not-loaded');

const oak = helpers.chooseCurrentCourseTemplates([
    item('OAK_standard', { courseName: 'C2-Beta', order: 0 }),
    item('ROS_Standard', { courseName: 'C1- Alpha', visible: false, labeled: false, order: 9 })
], 'C2-Beta');
ok('current-course OAK still stops', oak.status === 'oak');

function makeSelect(texts, selected) {
    const options = texts.map((text, index) => ({
        text: text,
        value: '',
        selected: index === selected
    }));
    const select = {
        options: options,
        selectedIndex: selected,
        valueWrites: 0,
        dispatchEvent() { return true; }
    };
    Object.defineProperty(select, 'value', {
        get() { return ''; },
        set() { select.valueWrites++; }
    });
    return select;
}

const qSelect = makeSelect(['OAK_standard', 'ROS_Standard', 'ROS_SBRT/SRS', 'RCO_Standard', 'RCO_SBRT'], 0);
ok('Q sets ROS_Standard by exact text and does not use select.value', helpers.selectExactTemplateOption(qSelect, 'ROS_Standard') === true && helpers.selectedTemplateText(qSelect) === 'ROS_Standard' && qSelect.valueWrites === 0 && qSelect.selectedIndex === 1);

const wSelect = makeSelect(['OAK_standard', 'ROS_Standard', 'ROS_SBRT/SRS', 'RCO_Standard', 'RCO_SBRT'], 0);
ok('W sets ROS_SBRT/SRS exactly', helpers.selectExactTemplateOption(wSelect, 'ROS_SBRT/SRS') === true && helpers.selectedTemplateText(wSelect) === 'ROS_SBRT/SRS' && wSelect.selectedIndex === 2);

const shiftQ = makeSelect(['OAK_standard', 'ROS_Standard', 'ROS_SBRT/SRS', 'RCO_Standard', 'RCO_SBRT'], 0);
ok('Shift+Q sets RCO_Standard exactly', helpers.selectExactTemplateOption(shiftQ, 'RCO_Standard') === true && helpers.selectedTemplateText(shiftQ) === 'RCO_Standard');

const shiftW = makeSelect(['OAK_standard', 'ROS_Standard', 'ROS_SBRT/SRS', 'RCO_Standard', 'RCO_SBRT'], 0);
ok('Shift+W sets RCO_SBRT exactly', helpers.selectExactTemplateOption(shiftW, 'RCO_SBRT') === true && helpers.selectedTemplateText(shiftW) === 'RCO_SBRT');

const wrong = makeSelect(['OAK_standard', 'ROS_Standard'], 0);
ok('a name that is not on the dropdown does not change it', helpers.selectExactTemplateOption(wrong, 'RCO_Standard') === false && wrong.selectedIndex === 0 && helpers.selectedTemplateText(wrong) === 'OAK_standard');

const near = makeSelect(['OAK_standard', 'ROS_standard'], 0);
ok('ROS_standard still matches the ROS Standard button', helpers.selectExactTemplateOption(near, 'ROS_Standard') === true && helpers.selectedTemplateText(near) === 'ROS_standard' && near.selectedIndex === 1);

if (failed) {
    process.exitCode = 1;
    console.log(failed + ' failed');
} else {
    console.log('all passed');
}
