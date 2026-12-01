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

ok('@version 3.70', /@version\s+3\.70\b/.test(src));
ok('no leftover 3.69', !/\b3\.69\b/.test(src));
ok('Q selects through the native value setter and an option click', src.includes("Object.getOwnPropertyDescriptor(proto, 'value')") && src.includes('HTMLSelectElement.prototype') && src.includes('function chooseOptionLikeUser(') && src.includes('option.click()'));
ok('check-templates bodies are compared without keeping the raw text', src.includes('Manual POST: [') && src.includes('Script POST: [') && src.includes('function noteTemplatePost('));

const helpers = new Function(
    fn('normalizeText')
    + fn('looseLabelKey')
    + fn('courseIdToken')
    + fn('courseSerial')
    + fn('textTrim')
    + fn('knownTemplateName')
    + fn('templateFamilyShort')
    + fn('collectTemplateEntries')
    + fn('summarizeTemplateBody')
    + fn('formatTemplateCounts')
    + fn('savedVerdict')
    + '\nreturn { summarizeTemplateBody, formatTemplateCounts, savedVerdict, knownTemplateName };'
)();

ok('body helpers extract', typeof helpers.summarizeTemplateBody === 'function');

const payload = JSON.stringify({
    patientName: 'Should Not Appear',
    mrn: '123456',
    courses: [
        { course: 'C1', templateName: 'ROS_Standard' },
        { course: 'C1', checkTemplate: 'ROS_Standard' },
        { course: 'C2', templateName: 'OAK_standard' }
    ]
});
const summary = helpers.summarizeTemplateBody(payload);
const counts = helpers.formatTemplateCounts(summary.entries);
ok('template counts keep names only', counts === 'OAK_standard x1, ROS_Standard x2' && counts.indexOf('Should') < 0 && counts.indexOf('123456') < 0);
ok('the current course is saved when its own entries are ROS', helpers.savedVerdict(summary.entries, 1, 'ROS') === 'Saved: C1 #1 ROS, C1 #2 ROS');
ok('an older course on OAK is not called the current save', helpers.savedVerdict(summary.entries, 2, 'ROS') === 'NOT saved: C2 #1 OAK');
ok('a chart-wide mix is not reported when the course is missing from the entries', helpers.savedVerdict([
    { course: 2, family: 'OAK', name: 'OAK_standard' }
], 1, 'ROS') === '');

const stale = helpers.summarizeTemplateBody(JSON.stringify([
    { courseNumber: 1, template: 'OAK_standard' },
    { courseNumber: 1, template: 'ROS_Standard' }
]));
ok('a stale model is visible as OAK beside ROS', helpers.savedVerdict(stale.entries, 1, 'ROS') === 'NOT saved: C1 #1 OAK, C1 #2 ROS');

if (failed) {
    process.exitCode = 1;
    console.log(failed + ' failed');
} else {
    console.log('all passed');
}
