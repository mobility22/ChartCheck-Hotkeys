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

ok('@version 3.74', /@version\s+3\.74\b/.test(src));
ok('no leftover 3.73', !/\b3\.73\b/.test(src));
ok('save notes do not include alert', !src.includes('alert('));

const helpers = new Function(
    "let buttons = [];\n"
    + "function findButtons() { return buttons; }\n"
    + fn('normalizeText')
    + fn('looseLabelKey')
    + fn('courseIdToken')
    + fn('courseSerial')
    + fn('courseNoteLabel')
    + fn('formatCourseReadings')
    + fn('safeRequestPath')
    + fn('formatSaveReport')
    + fn('savedTemplateToken')
    + fn('isControlVisible')
    + fn('findActionButton')
    + fn('pressControl')
    + fn('optionValueIsUnique')
    + fn('selectedTemplateText')
    + fn('fireSelectEvent')
    + fn('writeTemplateOption')
    + fn('writeTemplateOptionRobust')
    + fn('readSavedTemplate')
    + fn('createSaveWatcher')
    + "\nreturn { safeRequestPath, formatSaveReport, formatCourseReadings, savedTemplateToken, findActionButton, pressControl, writeTemplateOptionRobust, readSavedTemplate, createSaveWatcher, setButtons(list) { buttons = list; } };"
)();

ok('save helpers extract', typeof helpers.safeRequestPath === 'function');

const dirty = 'https://chart.example/patient/123456/templates?mrn=999888&name=Smith#section';
const cleaned = helpers.safeRequestPath(dirty);
ok('a request path drops the query and the id', cleaned === '/patient/:id/templates' && cleaned.indexOf('123456') < 0 && cleaned.indexOf('999888') < 0 && cleaned.indexOf('Smith') < 0);

ok('no write is reported when nothing was sent', helpers.formatSaveReport([]) === 'No save request was sent');
const sent = helpers.formatSaveReport([{ method: 'POST', path: '/patient/44/check-templates?id=9', status: 200, ms: 400, done: true }]);
ok('a successful save names the method, safe path, status, and time', sent === 'Save sent: POST /patient/:id/check-templates 200 in 0.4 s' && sent.indexOf('44') < 0 && sent.indexOf('?') < 0);
ok('a failed save is named as failed', helpers.formatSaveReport([{ method: 'POST', path: '/check-templates', status: 500, ms: 10, done: true }]).indexOf('Save failed: POST /check-templates 500') === 0);

const two = helpers.formatCourseReadings([
    { text: 'ROS_Standard', course: 'C1- Old' },
    { text: 'ROS_Standard', course: 'C2- New' },
    { text: 'OAK_standard', course: 'C2- New' }
]);
ok('each dropdown is labeled with its course, and the newest course can have two', two === 'C1 #1 ROS_Standard; C2 #1 ROS_Standard; C2 #2 OAK_standard');

const body = '{"patient":"Secret Name","mrn":"123456","template":"ROS_Standard"}';
ok('a saved body is reduced to the template family', helpers.savedTemplateToken(body) === 'ROS' && helpers.savedTemplateToken('still OAK_standard') === 'OAK');

const events = [];
const control = {
    disabled: false,
    dispatchEvent(event) { events.push(event.type); return true; },
    click() { events.push('click-method'); }
};
ok('a confirm control is clicked with a mouse sequence', src.includes("const types = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']") && helpers.pressControl(control) === true && events.indexOf('click-method') >= 0);

helpers.setButtons([
    { textContent: 'Yes, update', disabled: true, click() {} },
    { textContent: 'Yes, update', disabled: false, hidden: true, click() {} },
    { textContent: 'Yes, update', disabled: false, id: 'dialog', click() {} }
]);
ok('Yes, update uses the last visible enabled button', helpers.findActionButton('Yes, update').id === 'dialog');

const blank = {
    options: [{ text: 'OAK_standard', value: '', selected: true }, { text: 'ROS_Standard', value: '', selected: false }],
    selectedIndex: 0,
    valueWrites: 0,
    blurs: 0,
    events: [],
    dispatchEvent(event) { blank.events.push(event.type); return true; },
    blur() { blank.blurs++; }
};
Object.defineProperty(blank, 'value', { get() { return ''; }, set() { blank.valueWrites++; } });
ok('a blank option value is not assigned on the retry', helpers.writeTemplateOptionRobust(blank, 1) === 'ROS_Standard' && blank.valueWrites === 0 && blank.events.indexOf('blur') >= 0);

const unique = {
    options: [{ text: 'OAK_standard', value: 'oak', selected: true }, { text: 'ROS_Standard', value: 'ros', selected: false }],
    selectedIndex: 0,
    valueWrites: 0,
    events: [],
    dispatchEvent() { return true; },
    blur() {}
};
Object.defineProperty(unique, 'value', { get() { return unique.options[unique.selectedIndex].value; }, set(v) { unique.valueWrites++; unique.selectedIndex = unique.options.findIndex(option => option.value === v); } });
ok('a unique option value is assigned on the retry', helpers.writeTemplateOptionRobust(unique, 1) === 'ROS_Standard' && unique.valueWrites === 1 && unique.selectedIndex === 1);

const seen = [];
function FakeXHR() {}
FakeXHR.prototype.open = function () {};
FakeXHR.prototype.send = function () {};
FakeXHR.prototype.addEventListener = function () {};
const win = {
    fetch(input, init) {
        seen.push({ input: input, method: init && init.method });
        return Promise.resolve({ status: 200, text() { return Promise.resolve(body); } });
    },
    XMLHttpRequest: FakeXHR
};

(async () => {
    const watcher = helpers.createSaveWatcher(win);
    watcher.install();
    await win.fetch('/api/patient/123456/check-templates?mrn=999888', { method: 'POST' });
    const report = helpers.formatSaveReport(watcher.writes());
    ok('a hooked POST is reported without the id or query', report.indexOf('Save sent: POST /api/patient/:id/check-templates 200 in ') === 0 && report.indexOf('123456') < 0 && report.indexOf('999888') < 0);
    const saved = await helpers.readSavedTemplate([{ url: '/api/templates', path: '/api/templates' }], () => Promise.resolve(body));
    ok('the saved read reports ROS and not the record text', saved === 'ROS' && String(saved).indexOf('Secret') < 0 && String(saved).indexOf('123456') < 0);
    watcher.restore();
    const after = win.fetch;
    await after('/static/app.js', { method: 'GET' });
    ok('the fetch hook is removed', seen.length === 2 && seen[1].input === '/static/app.js');

    if (failed) {
        process.exitCode = 1;
        console.log(failed + ' failed');
    } else {
        console.log('all passed');
    }
})();
