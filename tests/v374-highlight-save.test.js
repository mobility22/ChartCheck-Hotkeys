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

ok('@version 3.78', /@version\s+3\.78\b/.test(src));
ok('no leftover 3.77', !/\b3\.77\b/.test(src));
ok('template save does not use alert', !src.includes('alert('));
ok('Apply and Yes are highlighted, not clicked by Q', src.includes('chartcheck-save-highlight') && src.includes('chartcheck-save-pulse') && src.includes("item.textContent.trim() === 'Yes, update'") && src.includes("item.textContent.trim() === 'Apply Check Templates Update'"));

const applyStart = src.indexOf('async function applyClickedTemplate(');
const applyEnd = src.indexOf('function oakTemplateWarning', applyStart);
const applySrc = src.slice(applyStart, applyEnd);
ok('Q highlights rows and does not click Apply or Yes', applySrc.indexOf('rowsNeedingTemplate') >= 0 && applySrc.indexOf('startSaveHighlight()') > 0 && applySrc.indexOf('.click(') < 0 && applySrc.indexOf('clickApplyUpdate') < 0);
ok('the pick note is one short line', src.includes('function guidePickNote(') && src.includes("Pick ' + templateName + ': '"));


if (failed) {
    process.exitCode = 1;
    console.log(failed + ' failed');
} else {
    console.log('all passed');
}
