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

const reviewSrc = sliceFn(
    '    async function reviewUntilFail',
    '    async function reviewApproveUntilFail'
);
const approveSrc = sliceFn(
    '    async function reviewApproveUntilFail',
    '    // ============================================================\n    // Actions'
);

ok('@version 3.80', /@version\s+3\.80\b/.test(src));
ok('no leftover 3.79', !/\b3\.79\b/.test(src));
ok('review counts the chart once, before OAK and before leaving it', (() => {
    const countAt = reviewSrc.indexOf('recordReviewedChart(');
    const oakAt = reviewSrc.indexOf('haltReviewIfOakTemplate(');
    const nextAt = reviewSrc.indexOf('loadNextPatient(');
    return countAt > 0 && oakAt > countAt && nextAt > countAt && reviewSrc.split('recordReviewedChart(').length === 2;
})());
ok('auto-approve counts the chart once, before OAK and before the approve click', (() => {
    const countAt = approveSrc.indexOf('recordReviewedChart(');
    const oakAt = approveSrc.indexOf('haltReviewIfOakTemplate(');
    const clickAt = approveSrc.indexOf('approveBtn.click(');
    return countAt > 0 && oakAt > countAt && clickAt > countAt && approveSrc.split('recordReviewedChart(').length === 2;
})());

const reviewPrelude = `let autoReviewActive=false,autoReviewMode='',autoReviewCount=0;const APPROVE_CHECK_INTERVAL=5;
const currentNonstop=()=>S.nonstop===true;
const currentReviewDelayMs=()=>0;
const updateOverlay=()=>{};
const waitForInitialPatientData=async()=>({id:S.idx});
const sleep=async()=>{};
const findFailLinks=()=>S.fails[S.idx]?[{click:()=>S.cf.push(S.idx)}]:[];
const getCurrentPatientIdentity=()=>({id:S.idx});
const detectPatientSite=()=>S.sites[S.idx];
const loadNextPatient=()=>{S.nextCalls++;if(S.idx+1>=S.sites.length)return false;S.idx++;return true;};
const waitForPatientIdentityChange=async()=>({id:S.idx});
const patientChanged=(a,b)=>a&&b&&a.id!==b.id;
const recordReviewedChart=(site)=>{S.auto++;if(site==='roseville')S.roseville++;else if(site==='rancho')S.rancho++;S.counted.push(site);};
const canApproveAndLoadNext=()=>true;
const setReviewNote=()=>{};
const ensureReviewTemplates=async()=>'ok';
const haltReviewIfOakTemplate=async()=>{S.oakChecks++;return S.oakAt===S.idx;};
const maybeResetCountsAtListTop=()=>{if(!S.atTop)return;S.roseville=0;S.rancho=0;S.reset=true;};
const console={log:()=>{}};
`;

const review = new Function('S', reviewPrelude + '\n' + reviewSrc + '\nreturn reviewUntilFail;');

function fresh(extra) {
    return Object.assign({
        sites: [],
        fails: [],
        idx: 0,
        cf: [],
        nextCalls: 0,
        oakChecks: 0,
        oakAt: -1,
        counted: [],
        roseville: 0,
        rancho: 0,
        auto: 0,
        atTop: false,
        reset: false,
        nonstop: false
    }, extra || {});
}

const approvePrelude = `let autoReviewActive=false,autoReviewMode='',autoReviewCount=0;
const updateOverlay=()=>{};
const setReviewNote=()=>{};
const waitForInitialPatientData=async()=>({id:S.idx});
const sleep=async()=>{};
const findFailLinks=()=>S.fails[S.idx]?[{click:()=>S.cf.push(S.idx)}]:[];
const getCurrentPatientIdentity=()=>({id:S.idx});
const detectPatientSite=()=>S.sites[S.idx];
const findButtons=()=>{
  if (S.idx+1>=S.sites.length) return [{textContent:'Approve and Load Next',disabled:true,click(){}}];
  return [{textContent:'Approve and Load Next',disabled:false,click(){S.idx++;}}];
};
const waitForPatientIdentityChange=async()=>({id:S.idx});
const patientChanged=(a,b)=>a&&b&&a.id!==b.id;
const recordReviewedChart=(site)=>{S.auto++;if(site==='roseville')S.roseville++;else if(site==='rancho')S.rancho++;S.counted.push(site);};
const haltReviewIfOakTemplate=async()=>{return S.oakAt===S.idx;};
const maybeResetCountsAtListTop=()=>{if(!S.atTop)return;S.roseville=0;S.rancho=0;S.reset=true;};
const console={log:()=>{}};
`;

const approve = new Function('S', approvePrelude + '\n' + approveSrc + '\nreturn reviewApproveUntilFail;');

(async () => {
    const three = fresh({
        sites: ['rancho', 'rancho', 'rancho'],
        fails: [false, false, false]
    });
    await review(three)(0, { skipInitialFail: false });
    ok('a run of 3 Rancho patients ends at 3', three.rancho === 3 && three.roseville === 0 && three.auto === 3 && three.counted.length === 3);

    const top = fresh({
        sites: ['roseville'],
        fails: [false],
        atTop: true,
        roseville: 7,
        rancho: 4
    });
    await review(top)(0, { skipInitialFail: false });
    ok('starting at the top resets, then counts the first patient', top.reset === true && top.roseville === 1 && top.rancho === 0 && top.counted.length === 1);

    const oak = fresh({
        sites: ['rancho', 'rancho', 'rancho'],
        fails: [false, false, false],
        oakAt: 1
    });
    await review(oak)(0, { skipInitialFail: false });
    ok('an OAK stop counts the stopped patient once and does not count past it', oak.rancho === 2 && oak.nextCalls === 1 && oak.counted.length === 2);

    const failStop = fresh({
        sites: ['roseville', 'roseville', 'roseville'],
        fails: [false, true, false]
    });
    await review(failStop)(0, { skipInitialFail: false });
    ok('a FAIL stop counts the stopped patient once', failStop.roseville === 2 && failStop.cf.length === 1 && failStop.counted.length === 2);

    const middle = fresh({
        sites: ['roseville', 'roseville'],
        fails: [false, false],
        atTop: false,
        roseville: 4
    });
    await review(middle)(0, { skipInitialFail: false });
    ok('a run from the middle does not reset and does not drop the last patient', middle.reset === false && middle.roseville === 6 && middle.counted.length === 2);

    const approved = fresh({
        sites: ['roseville', 'rancho', 'roseville'],
        fails: [false, false, false]
    });
    await approve(approved)(0);
    ok('auto-approve of 3 patients ends at 2 Roseville and 1 Rancho', approved.roseville === 2 && approved.rancho === 1 && approved.auto === 3);

    const approveOak = fresh({
        sites: ['rancho', 'rancho'],
        fails: [false, false],
        oakAt: 0
    });
    await approve(approveOak)(0);
    ok('auto-approve OAK on the first patient counts that patient once', approveOak.rancho === 1 && approveOak.counted.length === 1);

    if (failed) {
        process.exitCode = 1;
        console.log(failed + ' failed');
    } else {
        console.log('all passed');
    }
})();
