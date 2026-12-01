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

ok('@version 3.75', /@version\s+3\.75\b/.test(src));
ok('no leftover 3.74', !/\b3\.74\b/.test(src));
ok('template save does not use alert', !src.includes('alert('));
ok('each row waits half a second and can be retried twice', /for \(let pass = 0; pass < 3/.test(src) && src.includes('sleep(500)'));

const clickSrc = fn('clickExactTemplateOption');
ok('the row click does not assign select.value', clickSrc.indexOf('option.click()') > 0 && !/select\.value\s*=/.test(clickSrc));

const helpers = new Function(
    "let S = { button: null, stale: false, marked: false };\n"
    + fn('normalizeText')
    + fn('templateIntent')
    + fn('isOakTemplateDefault')
    + fn('optionMatchesIntent')
    + fn('selectedTemplateText')
    + fn('exactOptionIndex')
    + fn('clickExactTemplateOption')
    + fn('templateRowRegistered')
    + fn('knownTemplateName')
    + fn('templateFamilyShort')
    + fn('isUuid')
    + fn('templateNameForId')
    + fn('learnIdsFromSelect')
    + fn('sentTemplateLine')
    + "function findApplyUpdateButton() { return S.button; }\n"
    + "function controlModelStale() { return S.stale === true; }\n"
    + "function rowLooksChanged() { return S.marked === true; }\n"
    + "\nreturn { clickExactTemplateOption, templateRowRegistered, sentTemplateLine, learnIdsFromSelect, setState(state) { S = state; } };"
)();

ok('row helpers extract', typeof helpers.clickExactTemplateOption === 'function' && typeof helpers.sentTemplateLine === 'function');

function makeSelect(texts, selected) {
    const options = texts.map(text => ({ text: text, value: '', selected: false, clicks: 0 }));
    const select = {
        options: options,
        selectedIndex: selected,
        valueWrites: 0,
        events: [],
        dispatchEvent(event) {
            select.events.push(event && event.type);
            return true;
        }
    };
    Object.defineProperty(select, 'value', {
        get() { return ''; },
        set() { select.valueWrites++; }
    });
    options.forEach((option, index) => {
        option.selected = index === selected;
        option.click = function () {
            option.clicks++;
            options.forEach((item, itemIndex) => { item.selected = itemIndex === index; });
            select.selectedIndex = index;
        };
    });
    return select;
}

const clicked = makeSelect(['OAK_Standard', 'ROS_Standard'], 0);
ok('a plain option click selects that row', helpers.clickExactTemplateOption(clicked, 'ROS_Standard') === true && clicked.options[1].clicks === 1 && clicked.selectedIndex === 1 && clicked.valueWrites === 0 && clicked.events.length === 0);

const quiet = makeSelect(['OAK_Standard', 'ROS_Standard'], 0);
quiet.options[1].click = function () { quiet.options[1].clicks++; };
ok('a click that does not move the row uses the 3.60 selectedIndex fallback', helpers.clickExactTemplateOption(quiet, 'ROS_Standard') === true && quiet.options[1].clicks === 1 && quiet.selectedIndex === 1 && quiet.valueWrites === 0 && quiet.events.indexOf('change') >= 0 && quiet.events.indexOf('input') < 0);

helpers.setState({ button: { disabled: true }, stale: false, marked: false });
const shown = makeSelect(['OAK_Standard', 'ROS_Standard'], 1);
ok('a disabled Apply button means the row did not register', helpers.templateRowRegistered(shown, 'ROS_Standard') === false);
helpers.setState({ button: { disabled: false }, stale: false, marked: false });
ok('an enabled Apply button confirms the displayed row', helpers.templateRowRegistered(shown, 'ROS_Standard') === true);
helpers.setState({ button: { disabled: false }, stale: true, marked: false });
ok('a stale page model is not treated as registered', helpers.templateRowRegistered(shown, 'ROS_Standard') === false);
const oakShown = makeSelect(['OAK_Standard', 'ROS_Standard'], 0);
helpers.setState({ button: null, stale: false, marked: false });
ok('a row that still shows OAK is not registered', helpers.templateRowRegistered(oakShown, 'ROS_Standard') === false);

helpers.learnIdsFromSelect({
    options: [
        { text: 'OAK_Standard', value: OAK },
        { text: 'ROS_Standard', value: ROS }
    ]
});
const sent = helpers.sentTemplateLine(JSON.stringify([
    { planSer: 11, templateId: ROS },
    { planSer: 22, templateId: OAK }
]));
ok('the sent line names templates and hides ids', sent === 'Sent: row1 ROS_Standard, row2 OAK_Standard' && sent.indexOf('11') < 0 && sent.indexOf('22') < 0 && sent.indexOf(ROS) < 0 && sent.indexOf(OAK) < 0);
const partial = helpers.sentTemplateLine(JSON.stringify([
    { templateId: ROS },
    { templateId: '99999999-8888-4777-8666-555555555555' }
]));
ok('an unresolved template id is counted and not printed', partial === 'Sent: 2 entries, 1 unknown id' && partial.indexOf('99999999') < 0);

if (failed) {
    process.exitCode = 1;
    console.log(failed + ' failed');
} else {
    console.log('all passed');
}
