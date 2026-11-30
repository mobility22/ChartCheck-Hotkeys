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
    const start = src.indexOf('\n    function ' + name + '(');
    const end = src.indexOf('\n    function ', start + 1);

    if (start < 0 || end < 0) return '';

    return src.slice(start, end);
}

const WARNING = 'The check template is OAK. Change it to the RCO or ROS template for this course. Review is stopped.';

ok('@version 3.57', /@version\s+3\.57\b/.test(src));
ok('no leftover 3.56', !/\b3\.56\b/.test(src));
ok('panel title uses SCRIPT_VERSION', src.includes("titleText.textContent = 'ChartCheck v' + SCRIPT_VERSION"));
ok('OAK warning is a fixed sentence with no patient details', src.includes(WARNING) && !/\d/.test(WARNING) && !/patient|mrn|name|id/i.test(WARNING));
ok('empty template cache is not reused', /cachedTemplateSelects\s*&&\s*cachedTemplateSelects\.length > 0\s*&&\s*cachedTemplateSelects\.every\(isConnectedNode\)/.test(src));
ok('Q and W follow the current course before the mute return', /templateForCurrentCourse\(\s*action\.sbrt \? 'sbrt' : 'standard',\s*site\s*\)[\s\S]*?isTemplateHotkeyMuted\(action\.sitePair, !!action\.sbrt\)[\s\S]*?return;[\s\S]*?action\.run\(\)/.test(src));
ok('review halts on OAK before fail checks or the next chart', /ensureReviewTemplates\(\);[\s\S]*?haltReviewIfOakTemplate\(\)[\s\S]*?findFailLinks\(\)/.test(src));
ok('Apply is not clicked while a select is still OAK', /function scheduleTemplateApply\([\s\S]*?isOakTemplateDefault\(selectedTemplateText\(select\)\)[\s\S]*?return;[\s\S]*?Apply Check Templates Update/.test(src));

const choiceSrc = [
    fn('normalizeText'),
    fn('selectedTemplateText'),
    fn('isValidSiteTemplate'),
    fn('isOakTemplateDefault'),
    fn('templateKind'),
    fn('templateForCurrentCourse'),
    fn('courseTemplateForChoice'),
    fn('resolveTemplateChoice'),
    fn('rememberChosenCourseTemplate'),
    fn('optionLabel'),
    fn('applyTemplateOption'),
    fn('assignTemplateToSelects')
].join('\n');

ok('choice helpers extract', choiceSrc.includes('function applyTemplateOption(') && choiceSrc.includes('function resolveTemplateChoice('));

const choicePrelude = 'const VALID_CHECK_TEMPLATES = ["ROS_Standard", "ROS_SBRT/SRS", "RCO_Standard", "RCO_SBRT"];\n'
    + 'let chosenCheckTemplate = "";\n'
    + 'function detectPatientSite(){ return S.site; }\n';

const choice = new Function(
    'S',
    choicePrelude
    + choiceSrc
    + '\nreturn { templateForCurrentCourse, resolveTemplateChoice, rememberChosenCourseTemplate, applyTemplateOption, assignTemplateToSelects, isOakTemplateDefault };'
)({ site: 'roseville' });

function makeSelect(texts, selected, values) {
    const options = texts.map((text, index) => ({
        text,
        value: values ? values[index] : '',
        index,
        selected: index === selected
    }));
    const select = {
        options,
        selectedIndex: selected,
        valueWrites: 0,
        dispatchEvent() { return true; }
    };

    Object.defineProperty(select, 'value', {
        get() {
            const option = options[select.selectedIndex];
            return option ? String(option.value) : '';
        },
        set(next) {
            select.valueWrites++;
            const found = options.findIndex(option => String(option.value) === String(next));

            if (found >= 0) {
                select.selectedIndex = found;
                options.forEach((option, index) => {
                    option.selected = index === found;
                });
            }
        }
    });

    return select;
}

function selectedText(select) {
    const option = select.options[select.selectedIndex];
    return option ? option.text : '';
}

ok('Q on a Roseville course is ROS Standard', choice.templateForCurrentCourse('standard', 'roseville') === 'ROS_Standard');
ok('W on a Roseville course is ROS SBRT', choice.templateForCurrentCourse('sbrt', 'roseville') === 'ROS_SBRT/SRS');
ok('Q on a Rancho course is RCO Standard', choice.templateForCurrentCourse('standard', 'rancho') === 'RCO_Standard');
ok('W on a Rancho course is RCO SBRT', choice.templateForCurrentCourse('sbrt', 'rancho') === 'RCO_SBRT');

const oakOptions = ['OAK_standard', 'ROS_Standard', 'ROS_SBRT/SRS', 'RCO_Standard', 'RCO_SBRT'];

function applyKind(kind, site) {
    const select = makeSelect(oakOptions, 0);
    const name = choice.templateForCurrentCourse(kind, site);
    const applied = choice.applyTemplateOption(select, name);

    return { applied, text: selectedText(select), writes: select.valueWrites, name };
}

const qRose = applyKind('standard', 'roseville');
ok('Q switches OAK_standard to ROS_Standard even when option values collide', qRose.applied === true && qRose.text === 'ROS_Standard' && qRose.writes === 0);

const wRose = applyKind('sbrt', 'roseville');
ok('W switches OAK_standard to ROS_SBRT/SRS even when option values collide', wRose.applied === true && wRose.text === 'ROS_SBRT/SRS' && wRose.writes === 0);

const qRancho = applyKind('standard', 'rancho');
ok('Q switches OAK_standard to RCO_Standard for the current course', qRancho.applied === true && qRancho.text === 'RCO_Standard');

const wRancho = applyKind('sbrt', 'rancho');
ok('W switches OAK_standard to RCO_SBRT for the current course', wRancho.applied === true && wRancho.text === 'RCO_SBRT');

ok('lowercase OAK_standard is still the default OAK template', choice.isOakTemplateDefault('OAK_standard') === true && choice.isOakTemplateDefault('OAK_Standard') === true);

const untouched = makeSelect(oakOptions, 0);
ok('with no choice the default OAK_standard stays', choice.resolveTemplateChoice('', 'OAK_standard') === 'OAK_standard' && selectedText(untouched) === 'OAK_standard');
ok('an OAK value is not a choice and does not replace a course template', choice.resolveTemplateChoice('OAK_Standard', 'ROS_SBRT/SRS') === 'ROS_SBRT/SRS');

choice.rememberChosenCourseTemplate('ROS_SBRT/SRS');
ok('after W, the OAK default does not override the chosen template', choice.resolveTemplateChoice('', 'OAK_standard') === 'ROS_SBRT/SRS' && choice.resolveTemplateChoice('OAK_standard', 'OAK_Standard') === 'ROS_SBRT/SRS');

const held = makeSelect(oakOptions, 0);
const heldResult = choice.assignTemplateToSelects('ROS_Standard', [held]);
ok('a later Standard default does not replace the chosen SBRT template', heldResult.assigned === 1 && heldResult.missed === 0 && selectedText(held) === 'ROS_SBRT/SRS');

const fresh = new Function(
    'S',
    choicePrelude
    + choiceSrc
    + '\nreturn { assignTemplateToSelects, resolveTemplateChoice };'
)({ site: 'rancho' });
const plain = makeSelect(oakOptions, 0);
ok('with nothing chosen, assigning the default name leaves OAK_standard', fresh.assignTemplateToSelects('OAK_Standard', [plain]).assigned === 0 && selectedText(plain) === 'OAK_standard' && fresh.resolveTemplateChoice('', 'OAK_standard') === 'OAK_standard');

const auto = makeSelect(oakOptions, 0);
ok('with nothing chosen, the current course Standard template can still replace OAK', fresh.assignTemplateToSelects('RCO_Standard', [auto]).assigned === 1 && selectedText(auto) === 'RCO_Standard');

const haltSrc = [
    'const OAK_TEMPLATE_WARNING = ' + JSON.stringify(WARNING) + ';',
    fn('selectedTemplateText'),
    fn('isOakTemplateDefault'),
    fn('haltReviewIfOakTemplate')
].join('\n');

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
ok('review halt fires the OAK warning for OAK_standard', oakHalt.blocked === true && oakHalt.alerts.length === 1 && oakHalt.alerts[0] === WARNING);

const oakHaltCaps = runHalt('OAK_Standard');
ok('review halt fires the same warning for OAK_Standard', oakHaltCaps.blocked === true && oakHaltCaps.alerts[0] === WARNING);

['ROS_Standard', 'ROS_SBRT/SRS', 'RCO_Standard', 'RCO_SBRT'].forEach(template => {
    const result = runHalt(template);
    ok('review is not halted for ' + template, result.blocked === false && result.alerts.length === 0);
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
