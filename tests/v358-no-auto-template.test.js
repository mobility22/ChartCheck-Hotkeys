const fs = require('fs');
const path = require('path');

const srcPath = process.argv[2] || path.join(__dirname, '..', 'ChartCheck-Hotkeys.user.js');
const src = fs.readFileSync(srcPath, 'utf8');
let failed = 0;

function ok(name, cond) {
    console.log((cond ? 'PASS ' : 'FAIL ') + name);
    if (!cond) failed++;
}

const WARNING = 'The check template is OAK. Change it to the RCO or ROS template for this course. Review is stopped.';

ok('@version 3.58', /@version\s+3\.58\b/.test(src));
ok('no leftover 3.57', !/\b3\.57\b/.test(src));
ok('panel title uses SCRIPT_VERSION', src.includes("titleText.textContent = 'ChartCheck v' + SCRIPT_VERSION"));
ok('OAK warning text is unchanged and has no patient details', src.includes(WARNING) && !/\d/.test(WARNING) && !/patient|mrn/i.test(WARNING));

function assignmentLines(text) {
    return text.split('\n').filter(line => {
        if (/select\.value\s*=(?!=)/.test(line)) return true;
        if (/selectedIndex\s*=(?!=)/.test(line)) return true;
        if (/\.selected\s*=/.test(line)) return true;
        return false;
    });
}

const writes = assignmentLines(src);
ok('the script never assigns a template dropdown value or selected option', writes.length === 0);
if (writes.length) writes.forEach(line => console.log('  write: ' + line.trim()));

ok('stored template choice and restore are gone', !src.includes('chosenCheckTemplate') && !src.includes('maybeReapplyChosenTemplate') && !src.includes('scheduleTemplateApply') && !src.includes('rememberChosenCourseTemplate'));
ok('Q/W handlers do not call a template setter', !/function applyRosStandard\(\) \{\s*setTemplate\(/.test(src) && !/function applyRosSbrt\(\) \{\s*setTemplate\(/.test(src) && !/function applyRcoStandard\(\) \{\s*setTemplate\(/.test(src) && !/function applyRcoSbrt\(\) \{\s*setTemplate\(/.test(src));
ok('template buttons still exist and muted clicks are still ignored', /name: 'ROS Standard'[\s\S]*?run: applyRosStandard/.test(src) && /name: 'ROS SBRT'[\s\S]*?run: applyRosSbrt/.test(src) && /button\.addEventListener\('click'[\s\S]*?isTemplateHotkeyMuted\(action\.sitePair, !!action\.sbrt\)[\s\S]*?return;[\s\S]*?action\.run\(\)/.test(src));
ok('review does not click Apply Check Templates Update', !src.includes('Apply Check Templates Update') && !src.includes('function clickYesUpdate('));
ok('an OAK course stops review before the next chart', /ensureReviewTemplates\(\);[\s\S]*?haltReviewIfOakTemplate\(\)[\s\S]*?findFailLinks\(\)/.test(src));

function fn(name) {
    const start = src.indexOf('\n    function ' + name + '(');
    const end = src.indexOf('\n    function ', start + 1);

    if (start < 0 || end < 0) return '';

    return src.slice(start, end);
}

const haltSrc = [
    'const OAK_TEMPLATE_WARNING = ' + JSON.stringify(WARNING) + ';',
    fn('selectedTemplateText'),
    fn('isOakTemplateDefault'),
    fn('haltReviewIfOakTemplate')
].join('\n');

ok('halt helper extract', haltSrc.includes('function haltReviewIfOakTemplate(') && haltSrc.includes('function isOakTemplateDefault('));

function runHalt(template) {
    const S = { alerts: [], selects: [{ selectedIndex: 0, options: [{ text: template }] }] };
    const halt = new Function(
        'S',
        'let pageScanDirty = false;\nlet cachedTemplateSelects = null;\n'
        + 'function getTemplateSelects(){ return S.selects; }\n'
        + 'function alert(message){ S.alerts.push(message); }\n'
        + haltSrc
        + '\nreturn haltReviewIfOakTemplate;'
    )(S);

    return { blocked: halt(), alerts: S.alerts };
}

const oakHalt = runHalt('OAK_standard');
ok('OAK_standard blocks review and shows the existing warning', oakHalt.blocked === true && oakHalt.alerts.length === 1 && oakHalt.alerts[0] === WARNING);

const oakHaltCaps = runHalt('OAK_Standard');
ok('OAK_Standard blocks review with the same warning', oakHaltCaps.blocked === true && oakHaltCaps.alerts[0] === WARNING);

['ROS_Standard', 'ROS_SBRT/SRS', 'RCO_Standard', 'RCO_SBRT'].forEach(template => {
    const result = runHalt(template);
    ok(template + ' does not block review and shows no warning', result.blocked === false && result.alerts.length === 0);
});

const reviewSrc = src.slice(
    src.indexOf('    async function reviewUntilFail'),
    src.indexOf('    async function reviewApproveUntilFail')
);

const reviewPrelude = `let autoReviewActive=false,autoReviewMode='',autoReviewCount=0;const APPROVE_CHECK_INTERVAL=5;
const currentNonstop=()=>S.nonstop===true;
const currentReviewDelayMs=()=>0;
const updateOverlay=()=>{};
const waitForInitialPatientData=async()=>({id:S.idx});
const sleep=async()=>{};
const findFailLinks=()=>S.charts[S.idx]?[{click:()=>S.cf.push(S.idx)}]:[];
const getCurrentPatientIdentity=()=>({id:S.idx});
const detectPatientSite=()=>'roseville';
const loadNextPatient=()=>{S.nextCalls++;if(S.idx+1>=S.charts.length)return false;S.idx++;return true;};
const waitForPatientIdentityChange=async()=>({id:S.idx});
const patientChanged=(a,b)=>a&&b&&a.id!==b.id;
const recordReviewedChart=()=>{autoReviewCount++};
const canApproveAndLoadNext=()=>true;
const setReviewNote=()=>{};
const ensureReviewTemplates=async()=>'ok';
const console={log:()=>{}};
let pageScanDirty=false;let cachedTemplateSelects=null;
function getTemplateSelects(){return [{selectedIndex:0,options:[{text:S.template}]}];}
function alert(message){S.alerts.push(message);}
`;

const review = new Function(
    'S',
    reviewPrelude + haltSrc + '\n' + reviewSrc + '\nreturn reviewUntilFail;'
);

async function runReview(template, extra) {
    const S = Object.assign({
        template,
        charts: [false, false, true],
        idx: 0,
        cf: [],
        nextCalls: 0,
        alerts: [],
        nonstop: false
    }, extra || {});

    await review(S)(0, {});
    return S;
}

(async () => {
    const stopped = await runReview('OAK_standard');
    ok('OAK_standard stops review before the next chart and shows the warning', stopped.idx === 0 && stopped.nextCalls === 0 && stopped.cf.length === 0 && stopped.alerts.length === 1 && stopped.alerts[0] === WARNING);

    const stoppedNonstop = await runReview('OAK_Standard', { nonstop: true });
    ok('OAK still stops review when Nonstop is on', stoppedNonstop.idx === 0 && stoppedNonstop.nextCalls === 0 && stoppedNonstop.alerts.length === 1);

    const ros = await runReview('ROS_Standard');
    ok('ROS_Standard lets review continue to the next chart', ros.nextCalls > 0 && ros.idx === 2 && JSON.stringify(ros.cf) === JSON.stringify([2]) && ros.alerts.length === 0);

    const rosSbrt = await runReview('ROS_SBRT/SRS');
    ok('ROS_SBRT/SRS lets review continue', rosSbrt.nextCalls > 0 && rosSbrt.idx === 2 && rosSbrt.alerts.length === 0);

    const rco = await runReview('RCO_Standard');
    ok('RCO_Standard lets review continue', rco.nextCalls > 0 && rco.idx === 2 && rco.alerts.length === 0);

    const rcoSbrt = await runReview('RCO_SBRT');
    ok('RCO_SBRT lets review continue', rcoSbrt.nextCalls > 0 && rcoSbrt.idx === 2 && rcoSbrt.alerts.length === 0);

    if (failed) {
        process.exitCode = 1;
        console.log(failed + ' failed');
    } else {
        console.log('all passed');
    }
})();
