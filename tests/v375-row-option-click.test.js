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

ok('@version 3.78', /@version\s+3\.78\b/.test(src));
ok('no leftover 3.77', !/\b3\.77\b/.test(src));
ok('template save does not use alert', !src.includes('alert('));
ok('Q does not write dropdowns', !/function clickExactTemplateOption\(/.test(src) && !/function writeTemplateOption\(/.test(src));

const helpers = new Function(
    fn('normalizeText')
    + fn('templateIntent')
    + fn('isOakTemplateDefault')
    + fn('optionMatchesIntent')
    + fn('rowNeedsTemplate')
    + fn('guidePickNote')
    + "\nreturn { rowNeedsTemplate, guidePickNote };"
)();

ok('row helpers extract', typeof helpers.rowNeedsTemplate === 'function' && typeof helpers.guidePickNote === 'function');
ok('an OAK row needs the target and a matching row does not', helpers.rowNeedsTemplate('OAK_Standard', 'ROS_Standard') === true && helpers.rowNeedsTemplate('ROS_standard', 'ROS_Standard') === false);
ok('the note names only the rows to pick', helpers.guidePickNote('ROS_Standard', ['C1 #1', 'C1 #2']) === 'Pick ROS_Standard: C1 #1, C1 #2' && helpers.guidePickNote('ROS_Standard', []) === 'Highlighted Apply.');

if (failed) {
    process.exitCode = 1;
    console.log(failed + ' failed');
} else {
    console.log('all passed');
}
