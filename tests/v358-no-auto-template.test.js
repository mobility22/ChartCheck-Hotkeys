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

ok('@version 3.81', /@version\s+3\.81\b/.test(src));
ok('no leftover 3.80', !/\b3\.80\b/.test(src));
ok('panel title uses SCRIPT_VERSION', src.includes("titleText.textContent = 'ChartCheck v' + SCRIPT_VERSION"));
ok('unknown-site OAK warning still names RCO or ROS and has no patient details', src.includes(WARNING) && !/\d/.test(WARNING) && !/patient|mrn/i.test(WARNING));

function assignmentLines(text) {
    return text.split('\n').filter(line => {
        if (/select\.value\s*=(?!=)/.test(line)) return true;
        if (/selectedIndex\s*=(?!=)/.test(line)) return true;
        if (/\.selected\s*=/.test(line)) return true;
        return false;
    });
}

function body(name) {
    const marker = 'function ' + name + '(';
    const start = src.indexOf(marker);
    if (start < 0) return '';
    const next = src.indexOf('\n    function ', start + marker.length);
    const nextAsync = src.indexOf('\n    async function ', start + marker.length);
    let end = next;
    if (nextAsync >= 0 && (end < 0 || nextAsync < end)) end = nextAsync;
    return end > start ? src.slice(start, end) : '';
}

const automaticBodies = [
    body('reviewUntilFail'),
    body('reviewApproveUntilFail'),
    body('approveOnce'),
    body('refreshPatientSiteGray'),
    body('haltReviewIfOakTemplate'),
    body('ensureReviewTemplates')
].join('\n');
const automaticWrites = assignmentLines(automaticBodies);
ok('review, approve, and refresh do not write a template dropdown', automaticWrites.length === 0 && !automaticBodies.includes('Apply Check Templates Update') && !automaticBodies.includes('clickYesUpdate'));
if (automaticWrites.length) automaticWrites.forEach(line => console.log('  write: ' + line.trim()));

ok('stored template choice and restore are gone', !src.includes('chosenCheckTemplate') && !src.includes('maybeReapplyChosenTemplate') && !src.includes('scheduleTemplateApply') && !src.includes('rememberChosenCourseTemplate'));
ok('manual Q/W buttons are present', src.includes("button: 'Q'") && src.includes("button: 'W'") && src.includes("button: '⇧Q'") && src.includes("button: '⇧W'") && src.includes('function applyRosStandard'));
ok('Yes and Apply are highlighted and never clicked by the script', src.includes("item.textContent.trim() === 'Yes, update'") && src.includes("item.textContent.trim() === 'Apply Check Templates Update'") && !src.includes('function clickYesUpdate(') && !automaticBodies.includes('clickYesUpdate'));
ok('an OAK course stops review before the next chart', /ensureReviewTemplates\(\);[\s\S]*?haltReviewIfOakTemplate\(\)[\s\S]*?findFailLinks\(\)/.test(src));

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
const maybeResetCountsAtListTop=()=>{};
const haltReviewIfOakTemplate=async()=>{
  if (/^OAK_/i.test(String(S.template || '').trim())) {
    S.alerts.push(${JSON.stringify(WARNING)});
    return true;
  }
  return false;
};
const console={log:()=>{}};
`;

const review = new Function(
    'S',
    reviewPrelude + '\n' + reviewSrc + '\nreturn reviewUntilFail;'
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
