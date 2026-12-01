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

const OAK = 'The check template is OAK. Change it to the RCO template for this course. Review is stopped.';
const WRONG = 'The check template does not match this site. Change it to the RCO template. Review is stopped.';

ok('@version 3.74', /@version\s+3\.74\b/.test(src));
ok('no leftover 3.73', !/\b3\.73\b/.test(src));
ok('wrong-site warning is present', src.includes(WRONG));
ok('OAK detection is not limited to the OAK_ prefix', !/function isOakTemplateDefault\([\s\S]*?return \/\^OAK_\/i\.test/.test(src));

const helpers = new Function(
    "const VALID_CHECK_TEMPLATES = ['ROS_Standard', 'ROS_SBRT/SRS', 'RCO_Standard', 'RCO_SBRT'];\n"
    + 'const OAK_TEMPLATE_WARNING = ' + JSON.stringify(OAK) + ';\n'
    + 'const BLANK_TEMPLATE_WARNING = "blank";\n'
    + 'const TEMPLATE_NOT_LOADED_WARNING = "not-loaded";\n'
    + 'const TEMPLATE_UNVERIFIED_WARNING = "unverified";\n'
    + 'const WRONG_SITE_TEMPLATE_WARNING = ' + JSON.stringify(WRONG) + ';\n'
    + fn('normalizeText')
    + fn('isValidSiteTemplate')
    + fn('isOakTemplateDefault')
    + fn('templateFamily')
    + fn('optionLooksLikeCheckTemplate')
    + fn('looseLabelKey')
    + fn('courseIdToken')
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
    + '\nreturn { isOakTemplateDefault, optionLooksLikeCheckTemplate, assessCurrentCourseTemplates, selectExactTemplateOption, selectedTemplateText, templateFamily };'
)();

ok('rancho helpers extract', typeof helpers.isOakTemplateDefault === 'function' && typeof helpers.assessCurrentCourseTemplates === 'function');

['OAK_standard', 'OAK_Standard', 'OAK standard', 'OAK Standard', 'oak standard', 'OAK-standard', 'OAK'].forEach(text => {
    ok(text + ' counts as OAK', helpers.isOakTemplateDefault(text) === true);
});
ok('ROS_Standard is not OAK', helpers.isOakTemplateDefault('ROS_Standard') === false);
ok('RCO standard is not OAK', helpers.isOakTemplateDefault('RCO standard') === false);
ok('OAK standard is recognized as a check-template option', helpers.optionLooksLikeCheckTemplate('OAK standard') === true);
ok('RCO standard is recognized as a check-template option', helpers.optionLooksLikeCheckTemplate('RCO standard') === true);

function row(text, course) {
    return { text: text, courseName: course, visible: true, labeled: true, order: 0 };
}

const oakSpace = helpers.assessCurrentCourseTemplates([row('OAK standard', 'C1- Chest')], 'C1- Chest', 'rancho');
ok('Rancho OAK standard stops review', oakSpace.status === 'oak' && oakSpace.warning === OAK);

const oakHyphen = helpers.assessCurrentCourseTemplates([row('OAK-standard', 'C1- Chest')], '', 'rancho');
ok('Rancho OAK-standard stops review', oakHyphen.status === 'oak');

const wrongSite = helpers.assessCurrentCourseTemplates([row('ROS_Standard', 'C1- Chest')], 'C1- Chest', 'rancho');
ok('a ROS template on a Rancho course stops review', wrongSite.status === 'wrong-site' && wrongSite.warning === WRONG);

const roseWrong = helpers.assessCurrentCourseTemplates([row('RCO_Standard', 'C1- Chest')], 'C1- Chest', 'roseville');
ok('an RCO template on a Roseville course stops review', roseWrong.status === 'wrong-site');

const ranchoOk = helpers.assessCurrentCourseTemplates([row('RCO standard', 'C1- Chest')], 'C1- Chest', 'rancho');
ok('Rancho RCO standard proceeds', ranchoOk.status === 'ok');

const roseOk = helpers.assessCurrentCourseTemplates([row('ROS_Standard', 'C2-Beta')], 'C2-Beta', 'roseville');
ok('Roseville ROS_Standard proceeds', roseOk.status === 'ok');

const older = helpers.assessCurrentCourseTemplates([
    { text: 'OAK standard', courseName: 'C1- Old', visible: false, labeled: true, order: 0 },
    row('RCO_Standard', 'C2- Current')
], 'C2- Current', 'rancho');
ok('an older hidden OAK course does not stop a Rancho RCO course', older.status === 'ok');

function makeSelect(texts, selected) {
    const options = texts.map(text => ({ text: text, value: '' }));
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

const ranchoSelect = makeSelect(['OAK standard', 'RCO standard', 'RCO SBRT'], 0);
ok('Shift+Q on a Rancho dropdown selects RCO standard, not OAK', helpers.selectExactTemplateOption(ranchoSelect, 'RCO_Standard') === true && helpers.selectedTemplateText(ranchoSelect) === 'RCO standard' && ranchoSelect.selectedIndex === 1 && ranchoSelect.valueWrites === 0);

const ranchoSbrt = makeSelect(['OAK standard', 'RCO standard', 'RCO SBRT'], 0);
ok('Shift+W on a Rancho dropdown selects RCO SBRT', helpers.selectExactTemplateOption(ranchoSbrt, 'RCO_SBRT') === true && helpers.selectedTemplateText(ranchoSbrt) === 'RCO SBRT' && ranchoSbrt.selectedIndex === 2);

if (failed) {
    process.exitCode = 1;
    console.log(failed + ' failed');
} else {
    console.log('all passed');
}
