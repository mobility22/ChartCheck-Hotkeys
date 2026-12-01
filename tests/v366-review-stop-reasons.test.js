const fs = require('fs');
const path = require('path');

const srcPath = process.argv[2] || path.join(__dirname, '..', 'ChartCheck-Hotkeys.user.js');
const src = fs.readFileSync(srcPath, 'utf8');
let failed = 0;

function ok(name, cond) {
    console.log((cond ? 'PASS ' : 'FAIL ') + name);
    if (!cond) failed++;
}

function sliceFn(startMarker, endMarker) {
    const start = src.indexOf(startMarker);
    const end = src.indexOf(endMarker, start + startMarker.length);
    if (start < 0 || end < 0) return '';
    return src.slice(start, end);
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

const reviewSrc = sliceFn('    async function reviewUntilFail', '    async function reviewApproveUntilFail');
const approveSrc = sliceFn('    async function reviewApproveUntilFail', '    // ============================================================\n    // Actions');
const startSrc = sliceFn('    function startAutoApprove(', '    function stopAuto(');

ok('@version 3.71', /@version\s+3\.71\b/.test(src));
ok('no leftover 3.70', !/\b3\.70\b/.test(src));
ok('stop reasons do not use alert', !src.includes('alert('));
ok('an empty template list says template not ready', /if \(!selects\.length\) \{\s*setReviewNote\('Stopped: template not ready'/.test(src));
ok('losing tab focus does not stop a run', !/visibilitychange[\s\S]{0,200}autoReviewActive\s*=\s*false/.test(src));

const shared = fn('unexpectedStopNote') + `
const setReviewNote=(text)=>{ S.note=text; S.notes.push(text); };
const updateOverlay=()=>{};
const maybeResetCountsAtListTop=()=>{};
const recordReviewedChart=()=>{ autoReviewCount++; };
const console={log:()=>{}};
const getCurrentPatientIdentity=()=>({id:S.idx});
const detectPatientSite=()=>{ if (S.boom) throw new Error(S.boom); return 'roseville'; };
const findFailLinks=()=>S.fails[S.idx]?[{click:()=>{ S.cf.push(S.idx); }}]:[];
const patientChanged=(a,b)=>a&&b&&a.id!==b.id;
const loadNextPatient=()=>{ if (S.blockNext) return false; if (S.idx+1>=S.sites.length) return false; S.idx++; return true; };
const waitForPatientIdentityChange=async(before)=>{ if (S.nextMode==='timeout') return null; if (S.nextMode==='same') return before; return {id:S.idx}; };
const haltReviewIfOakTemplate=async()=>{ if (!S.oakNote) return false; setReviewNote(S.oakNote); return true; };
`;

const reviewPrelude = `let autoReviewActive=false,autoReviewMode='',autoReviewCount=0;const APPROVE_CHECK_INTERVAL=5;
const currentNonstop=()=>S.nonstop===true;
const currentReviewDelayMs=()=>S.delayMs||0;
const sleep=async()=>{ if (S.stopInDelay) autoReviewActive=false; };
const waitForInitialPatientData=async()=>{ if (S.stopBeforeStart){ autoReviewActive=false; return null; } if (S.noInitial) return null; return {id:0}; };
const ensureReviewTemplates=async()=>{ if (S.templateResult!=='ok'){ setReviewNote(S.templateNote||'Template needed'); return 'stop'; } return 'ok'; };
const canApproveAndLoadNext=()=>S.queueOk!==false;
` + shared;

const approvePrelude = `let autoReviewActive=false,autoReviewMode='',autoReviewCount=0;
const sleep=async()=>{ if (S.stopInDelay) autoReviewActive=false; };
const waitForInitialPatientData=async()=>{ if (S.stopBeforeStart){ autoReviewActive=false; return null; } if (S.noInitial) return null; return {id:0}; };
const findButtons=()=>{
  if (S.missingButton) return [];
  const last=S.idx+1>=S.sites.length;
  return [{textContent:'Approve and Load Next', disabled: !!S.disabled || last, click(){ if(!S.noClick) S.idx++; }}];
};
` + shared;

const review = new Function('S', reviewPrelude + '\n' + reviewSrc + '\nreturn reviewUntilFail;');
const approve = new Function('S', approvePrelude + '\n' + approveSrc + '\nreturn reviewApproveUntilFail;');

function fresh(extra) {
    return Object.assign({
        note: '',
        notes: [],
        sites: ['roseville', 'roseville'],
        fails: [false, false],
        idx: 0,
        cf: [],
        delayMs: 0,
        stopInDelay: false,
        stopBeforeStart: false,
        noInitial: false,
        oakNote: '',
        templateResult: 'ok',
        templateNote: '',
        nextMode: 'ok',
        blockNext: false,
        queueOk: true,
        boom: '',
        nonstop: false,
        missingButton: false,
        disabled: false,
        noClick: false
    }, extra || {});
}

(async () => {
    let S = fresh({ noInitial: true });
    await review(S)(0, { skipInitialFail: false });
    ok('review names a patient that did not load', S.note === 'Stopped: current patient did not load after 5 s');

    S = fresh({ stopBeforeStart: true });
    await review(S)(0, { skipInitialFail: false });
    ok('review names the stop button during the opening wait', S.note === 'Stopped: stop button');

    S = fresh({ delayMs: 5, stopInDelay: true });
    await review(S)(0, { skipInitialFail: false });
    ok('review names the stop button during the delay', S.note === 'Stopped: stop button');

    S = fresh({ oakNote: 'The check template is OAK. Change it to the ROS template for this course. Review is stopped.' });
    await review(S)(0, { skipInitialFail: false });
    ok('review keeps the template guard reason', S.note === S.oakNote && S.note.length > 0);

    S = fresh({ templateResult: 'stop', templateNote: 'Template needed' });
    await review(S)(0, { skipInitialFail: false });
    ok('review keeps the template-needed reason', S.note === 'Template needed');

    S = fresh({ sites: ['roseville', 'roseville'], fails: [false, true] });
    await review(S)(0, { skipInitialFail: false });
    ok('review names the FAIL chart', S.note === 'Stopped: FAIL found on chart 2' && S.cf.length === 1);

    S = fresh({ sites: ['roseville'], fails: [false] });
    await review(S)(0, { skipInitialFail: false });
    ok('review says when the list is finished', S.note === 'Finished: reached end of list');

    S = fresh({ nextMode: 'timeout' });
    await review(S)(0, { skipInitialFail: false });
    ok('review names a next patient that did not load', S.note === 'Stopped: next patient did not load after 5 s');

    S = fresh({ nextMode: 'same' });
    await review(S)(0, { skipInitialFail: false });
    ok('review names a patient that did not change', S.note === 'Stopped: same patient after next');

    S = fresh({
        sites: ['roseville', 'roseville', 'roseville', 'roseville', 'roseville', 'roseville'],
        fails: [false, false, false, false, false, false],
        queueOk: false
    });
    await review(S)(0, { skipInitialFail: false });
    ok('review names a failed queue check', S.note === 'Stopped: approve queue check failed on chart 5');

    S = fresh({ boom: 'Failed for MRN 123456 user@hospital' });
    await review(S)(0, { skipInitialFail: false });
    ok('review names an unexpected error without an id or address', S.note.indexOf('Stopped: unexpected error:') === 0 && S.note.indexOf('123456') < 0 && S.note.indexOf('@') < 0 && S.note.length > 'Stopped: unexpected error:'.length);

    S = fresh({ noInitial: true, sites: ['rancho'] });
    await approve(S)(0);
    ok('auto-approve names a patient that did not load', S.note === 'Stopped: current patient did not load after 5 s');

    S = fresh({ stopInDelay: true });
    await approve(S)(5);
    ok('auto-approve names the stop button during the delay', S.note === 'Stopped: stop button');

    S = fresh({ fails: [true, false], sites: ['roseville', 'roseville'] });
    await approve(S)(0);
    ok('auto-approve names the FAIL chart', S.note === 'Stopped: FAIL found on chart 1');

    S = fresh({ sites: ['roseville'], disabled: true });
    await approve(S)(0);
    ok('auto-approve says when the list is finished', S.note === 'Finished: reached end of list');

    S = fresh({ missingButton: true });
    await approve(S)(0);
    ok('auto-approve names a missing approve button', S.note === 'Stopped: Approve and Load Next button not found');

    S = fresh({ nextMode: 'timeout', sites: ['roseville', 'roseville'] });
    await approve(S)(0);
    ok('auto-approve names a next patient that did not load', S.note === 'Stopped: next patient did not load after 5 s');

    S = fresh({ nextMode: 'same', sites: ['roseville', 'roseville'] });
    await approve(S)(0);
    ok('auto-approve names a patient that did not change', S.note === 'Stopped: same patient after approve');

    S = fresh({ boom: 'Cannot read property of null' });
    await approve(S)(0);
    ok('auto-approve names an unexpected error', S.note === 'Stopped: unexpected error: Cannot read property of null');

    const cancel = new Function(
        'S',
        'let autoReviewActive=false, autoReviewMode="";\n'
        + 'const confirm=()=>false;\n'
        + 'const setReviewNote=(text)=>{ S.note=text; };\n'
        + 'const updateOverlay=()=>{};\n'
        + 'const runLocked=()=>{ S.ran=true; };\n'
        + startSrc
        + '\nreturn startAutoApprove;'
    );
    const cancelled = { note: '', ran: false };
    cancel(cancelled)();
    ok('cancelling auto-approve names that choice', cancelled.note === 'Stopped: auto-approve cancelled' && cancelled.ran === false);

    if (failed) {
        process.exitCode = 1;
        console.log(failed + ' failed');
    } else {
        console.log('all passed');
    }
})();
