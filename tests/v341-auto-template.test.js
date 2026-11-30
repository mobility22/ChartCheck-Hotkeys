const fs = require('fs');
const path = require('path');

const srcPath = process.argv[2] || path.join(__dirname, '..', 'ChartCheck-Hotkeys.user.js');
const src = fs.readFileSync(srcPath, 'utf8');
let failed = 0;

function ok(name, cond) {
    console.log((cond ? 'PASS ' : 'FAIL ') + name);
    if (!cond) failed++;
}

ok('@version 3.60', /@version\s+3\.60\b/.test(src));
ok('no leftover 3.59', !/\b3\.59\b/.test(src));
ok('panel title uses SCRIPT_VERSION', src.includes("titleText.textContent = 'ChartCheck v' + SCRIPT_VERSION"));

ok('v3.34 debug status names stay gone', !src.includes('chartcheck-template-status') && !src.includes('templateStatus') && !src.includes('updateTemplateStatusLine') && !src.includes('formatTemplateStatus') && !src.includes('siteStatusCode'));
ok('Review uses a separate review note, not the removed debug line', src.includes("reviewNote.className = 'chartcheck-review-note'") && src.includes('function setReviewNote('));
ok('ambiguous stop uses the stated panel message', src.includes("'Template needed'"));
ok('unknown site or fx has a stop message', src.includes("'Template needed'"));
ok('Review loop checks the template before FAIL checks', /while \(autoReviewActive\) \{[\s\S]*ensureReviewTemplates\(\)[\s\S]*haltReviewIfOakTemplate\(\)[\s\S]*findFailLinks\(\)/.test(src));
ok('no automatic template dropdown writer remains', !src.includes('function setTemplate(') && !src.includes('function assignTemplateToSelects(') && !src.includes('function applyTemplateAndWait(') && !src.includes('function applyTemplateOption('));
ok('review does not assign a template to unfilled dropdowns', !src.includes('decision.unfilledIndexes') && !/function ensureReviewTemplates\([\s\S]*?Apply Check Templates Update/.test(src));

const start = src.indexOf('    function templateReviewDecision(');
const end = src.indexOf('    function checksNeedTemplatePrompt(');
ok('templateReviewDecision extract', start >= 0 && end > start);

const templateReviewDecision = new Function(
    src.slice(start, end) + '\nreturn templateReviewDecision;'
)();

function decide(site, fx, states) {
    return templateReviewDecision(site, states.map((s) => ({
        filled: !!s.filled,
        unselected: !s.filled,
        tableFound: !s.filled && fx != null,
        totalFractions: s.filled ? null : fx
    })));
}

function unfilled() {
    return { filled: false, text: 'OAK_Standard' };
}

function filled(text) {
    return { filled: true, text: text };
}

const auto30 = decide('roseville', 30, [unfilled()]);
ok('fx 30 stops for a manual template and does not auto-select', auto30.action === 'stop' && auto30.message === 'Template needed' && auto30.templateName == null);

const auto30rco = decide('rancho', 16, [unfilled()]);
ok('fx 16 at Rancho stops for a manual template', auto30rco.action === 'stop' && auto30rco.templateName == null);

const stop5 = decide('roseville', 5, [unfilled()]);
ok('fx 5 stops for a manual Std or SBRT pick', stop5.action === 'stop' && stop5.message === 'Template needed');

const stop1 = decide('rancho', 1, [unfilled()]);
ok('fx 1 also stops as ambiguous', stop1.action === 'stop' && stop1.message === 'Template needed');

const stopUnknownFx = decide('roseville', null, [unfilled()]);
ok('unknown fx stops and does not guess', stopUnknownFx.action === 'stop' && stopUnknownFx.message === 'Template needed');

const stopUnknownSite = decide('unknown', 30, [unfilled()]);
ok('unknown site stops and does not guess', stopUnknownSite.action === 'stop' && stopUnknownSite.message === 'Template needed');

const already = decide('roseville', 30, [filled('ROS_Standard')]);
ok('already-selected template is left untouched', already.action === 'ok' && already.templateName == null && already.unfilledIndexes == null);

const alreadyLowFx = decide('roseville', 3, [filled('ROS_SBRT/SRS')]);
ok('already-selected SBRT at fx<=5 is left untouched', alreadyLowFx.action === 'ok');

const mixedAuto = decide('roseville', 30, [filled('ROS_Standard'), unfilled()]);
ok('fx 30 with a mixed page stops instead of auto-selecting', mixedAuto.action === 'stop' && mixedAuto.templateName == null);

const mixedStop = decide('roseville', 5, [filled('ROS_Standard'), unfilled()]);
ok('fx<=5 stops if any dropdown is unfilled', mixedStop.action === 'stop' && mixedStop.message === 'Template needed');

if (failed) {
    process.exitCode = 1;
    console.log(failed + ' failed');
} else {
    console.log('all passed');
}
