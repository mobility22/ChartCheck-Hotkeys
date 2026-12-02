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

ok('@version 3.80', /@version\s+3\.80\b/.test(src));
ok('no leftover 3.79', !/\b3\.79\b/.test(src));

const applyStart = src.indexOf('async function applyClickedTemplate(');
const applyEnd = src.indexOf('function oakTemplateWarning', applyStart);
const applySrc = src.slice(applyStart, applyEnd);
const scans = applySrc.split('readCurrentCourseAssessment(').length - 1;
ok('Q scans the template rows once', scans === 1 && applySrc.indexOf('readCurrentFractionCourseName') < 0);
ok('Q shows the note before any timer', applySrc.indexOf('setReviewNote(note') > 0 && applySrc.indexOf('setInterval') < 0);
ok('the script does not hook fetch or XHR', !src.includes('function installTemplateBodyHook(') && !src.includes('XMLHttpRequest'));

function Node(tag) {
    this.tagName = tag;
    this.children = [];
    this.parentElement = null;
    this.shadowRoot = null;
    this.textContent = '';
    this.id = '';
}

Node.prototype.append = function (child) {
    child.parentElement = this;
    child.previousElementSibling = this.children.length ? this.children[this.children.length - 1] : null;
    this.children.push(child);
    return child;
};

Node.prototype.querySelectorAll = function (selector) {
    const out = [];
    const want = selector === '*' ? null : selector;
    const walk = node => {
        node.children.forEach(child => {
            if (!want || child.tagName === want) out.push(child);
            walk(child);
            if (child.shadowRoot) walk(child.shadowRoot);
        });
    };
    walk(this);
    return out;
};

function buildTree(count) {
    const root = new Node('div');
    let parent = root;

    for (let i = 0; i < count; i++) {
        const node = new Node(i % 50 === 0 ? 'select' : 'div');
        parent.append(node);
        if (i % 30 === 0) parent = node;
        if (i % 120 === 0) parent = root;
        if (i % 400 === 0) node.shadowRoot = new Node('shadow');
    }

    return root;
}

const helpers = new Function(
    fn('isOwnPanelNode')
    + fn('forEachShadowRoot')
    + fn('collectDeepByQuery')
    + '\nreturn { collectDeepByQuery };'
)();

function elapsed(work, repeats) {
    const start = process.hrtime.bigint();

    for (let i = 0; i < repeats; i++) work();

    return Number(process.hrtime.bigint() - start) / 1e6;
}

const root = buildTree(8000);
const repeats = 25;
let sink = 0;

function walkRow(select) {
    let node = select;

    for (let depth = 0; depth < 14 && node; depth++) {
        let sib = node;
        let steps = 0;

        while (sib && steps < 6) {
            sink += String(sib.textContent || '').length;
            sib = sib.previousElementSibling;
            steps++;
        }

        node = node.parentElement;
    }
}

function scanOnce() {
    helpers.collectDeepByQuery(root, 'select', []).forEach(walkRow);
}

function scanTwice() {
    scanOnce();
    scanOnce();
}

for (let i = 0; i < 4; i++) {
    scanOnce();
    scanTwice();
}

function median(work) {
    const times = [];

    for (let sample = 0; sample < 7; sample++) times.push(elapsed(work, repeats));
    times.sort((a, b) => a - b);

    return times[3];
}

const once = median(scanOnce);
const twice = median(scanTwice);
console.log('synthetic scan once ' + once.toFixed(1) + ' ms, twice ' + twice.toFixed(1) + ' ms, median of 7 x ' + repeats + ' runs, sink ' + sink);
ok('one page scan is faster than the old double scan', once > 0 && once * 1.4 < twice);

if (failed) {
    process.exitCode = 1;
    console.log(failed + ' failed');
} else {
    console.log('all passed');
}
