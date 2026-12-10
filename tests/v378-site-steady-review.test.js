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

ok('@version 3.81', /@version\s+3\.81\b/.test(src));
ok('no leftover 3.80', !/\b3\.80\b/.test(src));
ok('a label class changes only when the mute state differs', src.includes('if (has === mute) return'));
ok('Review is a grid button and the panel stays draggable', !src.includes('chartcheck-review-corner') && !src.includes('chartcheck-review-spacer') && !src.includes('chartcheck-title-actions') && src.includes('makePanelDraggable(root, title)') && src.includes("name: 'Review'") && src.includes("button: 'R'"));

const orderStart = src.indexOf('        const buttonOrder = [');
const orderEnd = src.indexOf('        ];', orderStart);
const buttonOrder = src.slice(orderStart, orderEnd);
ok('grid order is S, Review, Nonstop, Delay, site labels, Auto-approve, Approve, then Fail and Stop', /'S',\s*'R',\s*'NONSTOP',\s*'DELAY',\s*'Q',\s*'W',\s*'⇧Q',\s*'⇧W',\s*'⌃⇧R',\s*'A',\s*'D',\s*'F',\s*'X'/.test(buttonOrder));

const overlayStart = src.indexOf('function createOverlay(');
const overlayEnd = src.indexOf('function ensureOverlay(', overlayStart);
const overlay = src.slice(overlayStart, overlayEnd);
ok('Review is not placed in the title bar', overlay.indexOf('chartcheck-review-corner') < 0 && overlay.indexOf("action.button === 'R'") < 0 && overlay.indexOf('title.appendChild(ldh)') > 0);

const helpers = new Function(
    'let lastStableSite = "";\n'
    + 'let lastStableFractions = null;\n'
    + fn('templateIntent')
    + fn('shouldMuteSiteSbrt')
    + fn('isSiteTemplateMuted')
    + fn('guideTemplateForFractions')
    + fn('settledGrayReading')
    + '\nreturn { guideTemplateForFractions, settledGrayReading, shouldMuteSiteSbrt, isSiteTemplateMuted };'
)();

ok('fraction helpers extract', typeof helpers.guideTemplateForFractions === 'function');
ok('more than 5 fractions at Roseville names only ROS_Standard', helpers.guideTemplateForFractions('ROS_SBRT/SRS', 'roseville', 6) === 'ROS_Standard' && helpers.guideTemplateForFractions('RCO_SBRT', 'roseville', 30) === 'ROS_Standard' && helpers.shouldMuteSiteSbrt(6) === true);
ok('exactly 5 fractions keeps the SBRT request', helpers.guideTemplateForFractions('ROS_SBRT/SRS', 'roseville', 5) === 'ROS_SBRT/SRS' && helpers.shouldMuteSiteSbrt(5) === false);
ok('unknown fractions keep the SBRT request', helpers.guideTemplateForFractions('RCO_SBRT', 'rancho', null) === 'RCO_SBRT' && helpers.shouldMuteSiteSbrt(null) === false);
ok('more than 5 fractions at Rancho names only RCO_Standard', helpers.guideTemplateForFractions('RCO_SBRT', 'rancho', 28) === 'RCO_Standard' && helpers.guideTemplateForFractions('ROS_Standard', 'rancho', 28) === 'ROS_Standard');

ok('an unknown re-read keeps the last site and fraction total', helpers.settledGrayReading('roseville', 30).site === 'roseville' && helpers.settledGrayReading('unknown', null).site === 'roseville' && helpers.settledGrayReading('unknown', null).fractions === 30);
ok('a real fraction change replaces the held total', helpers.settledGrayReading('roseville', 5).fractions === 5 && helpers.shouldMuteSiteSbrt(5) === false);

if (failed) {
    process.exitCode = 1;
    console.log(failed + ' failed');
} else {
    console.log('all passed');
}
