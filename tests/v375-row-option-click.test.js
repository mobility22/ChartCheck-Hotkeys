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

ok('@version 3.76', /@version\s+3\.76\b/.test(src));
ok('no leftover 3.75', !/\b3\.75\b/.test(src));
ok('template save does not use alert', !src.includes('alert('));
ok('Q does not write dropdowns', !/function clickExactTemplateOption\(/.test(src) && !/function writeTemplateOption\(/.test(src));

const helpers = new Function(
    fn('normalizeText')
    + fn('templateIntent')
    + fn('isOakTemplateDefault')
    + fn('optionMatchesIntent')
    + fn('rowNeedsTemplate')
    + fn('guidePickNote')
    + fn('knownTemplateName')
    + fn('templateFamilyShort')
    + fn('isUuid')
    + fn('templateNameForId')
    + fn('learnIdsFromSelect')
    + fn('sentTemplateLine')
    + "\nreturn { rowNeedsTemplate, guidePickNote, sentTemplateLine, learnIdsFromSelect };"
)();

ok('row helpers extract', typeof helpers.rowNeedsTemplate === 'function' && typeof helpers.sentTemplateLine === 'function');
ok('an OAK row needs the target and a matching row does not', helpers.rowNeedsTemplate('OAK_Standard', 'ROS_Standard') === true && helpers.rowNeedsTemplate('ROS_standard', 'ROS_Standard') === false);
ok('the note names only the rows to pick', helpers.guidePickNote('ROS_Standard', ['C1 #1', 'C1 #2']) === 'Pick ROS_Standard: C1 #1, C1 #2' && helpers.guidePickNote('ROS_Standard', []) === 'Highlighted Apply.');

helpers.learnIdsFromSelect({
    options: [
        { text: 'OAK_Standard', value: OAK },
        { text: 'ROS_Standard', value: ROS }
    ]
});
const sent = helpers.sentTemplateLine(JSON.stringify([
    { planSer: 11, templateId: ROS },
    { planSer: 22, templateId: OAK }
]));
ok('the sent line names templates and hides ids', sent === 'Sent: row1 ROS_Standard, row2 OAK_Standard' && sent.indexOf('11') < 0 && sent.indexOf('22') < 0 && sent.indexOf(ROS) < 0 && sent.indexOf(OAK) < 0);
const partial = helpers.sentTemplateLine(JSON.stringify([
    { templateId: ROS },
    { templateId: '99999999-8888-4777-8666-555555555555' }
]));
ok('an unresolved template id is counted and not printed', partial === 'Sent: 2 entries, 1 unknown id' && partial.indexOf('99999999') < 0);

if (failed) {
    process.exitCode = 1;
    console.log(failed + ' failed');
} else {
    console.log('all passed');
}
