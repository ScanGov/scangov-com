/*
 * Good bot scan page: start a scan-check job on the auditor, poll it, and show
 * each step as it lands. Rendering lives in scan-check-render.js (tested).
 *
 * Flow (auditor docs/good-bot-scan-lighthouse-plan.md): GET /scan-check?url=
 * starts the job and returns { jobId, status, robots }; GET /scan-check?jobId=
 * returns the job with steps, verdict, code, reason, refusals and attribution.
 * The job runs the same requests the audit runs, Lighthouse's Chrome included,
 * so the verdict is what an audit of this site would conclude today.
 *
 * Messages come from the catalog (see the messages skill in ScanGov/skills):
 * public/js/messages.js and action-buttons.js load first.
 */
import {
  resolveStatusCode, renderProgress, renderResults, verdictKey, checkAnotherSiteButton,
} from './scan-check-render.js';

const API_BASE = 'https://audits.my.scangov.com';
// Published at build time from ScanGov/data status.json (see _data/statusDefs.js).
const STATUS_DEFS_URL = '/data/status.json';
const POLL_INTERVAL_MS = 4000;
const GIVE_UP_AFTER_MS = 90000;

let statusDefsPromise = null;
function getStatusDefs() {
  if (!statusDefsPromise) {
    statusDefsPromise = fetch(STATUS_DEFS_URL).then((r) => r.json()).catch(() => []);
  }
  return statusDefsPromise;
}

const form = document.getElementById('scan-check-form');
const formSection = document.getElementById('scan-form');
const loadingSection = document.getElementById('scan-loading');
const statusSection = document.getElementById('scan-status');
const progressSection = document.getElementById('scan-progress');
const resultsSection = document.getElementById('scan-results');
const siteInput = document.getElementById('site');

let activeRun = 0; // a new check abandons the polling of the previous one

function showForm() {
  activeRun++;
  formSection.classList.remove('d-none');
  loadingSection.classList.add('d-none');
  resultsSection.classList.add('d-none');
  siteInput.value = '';
  siteInput.focus();
  location.hash = '';
}

// The progress message is set once per check, so it is announced once; the
// steps table under it fills in quietly.
function startLoading(domain) {
  formSection.classList.add('d-none');
  resultsSection.classList.add('d-none');
  statusSection.replaceChildren(window.sgMessages.render('goodBot.check.busy', { domain }));
  progressSection.innerHTML = '';
  progressSection.setAttribute('aria-busy', 'true');
  loadingSection.classList.remove('d-none');
}

function showProgress(html) {
  progressSection.innerHTML = html;
}

// A catalog message above the details (if any). The form that had focus is
// hidden now, so focus moves to the message.
function showResults(key, vars, html = '') {
  formSection.classList.add('d-none');
  loadingSection.classList.add('d-none');
  statusSection.replaceChildren();
  progressSection.removeAttribute('aria-busy');
  const message = window.sgMessages.render(key, vars, { className: 'mb-4' });
  message.tabIndex = -1;
  resultsSection.innerHTML = html || checkAnotherSiteButton();
  resultsSection.prepend(message);
  resultsSection.classList.remove('d-none');
  message.focus();
  const newCheckBtn = document.getElementById('new-check-btn');
  if (newCheckBtn) newCheckBtn.addEventListener('click', showForm);
}

// action-buttons.js copies data-copy-value and shows the check.
function wireReportLink(domain) {
  const input = document.getElementById('report-url');
  const button = document.getElementById('copy-report-btn');
  if (!input || !button) return;
  input.value = `${location.origin}${location.pathname}#${encodeURIComponent(domain)}`;
  button.dataset.copyValue = input.value;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function readJson(response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`);
  return body;
}

async function runScan(domain) {
  const run = ++activeRun;
  location.hash = domain;
  startLoading(domain);
  showProgress(renderProgress({ steps: {}, robots: null }, domain));

  let job;
  try {
    const [started, statusDefs] = await Promise.all([
      fetch(`${API_BASE}/scan-check?url=${encodeURIComponent(domain)}`).then(readJson),
      getStatusDefs(),
    ]);
    job = started;
    if (run !== activeRun) return;
    showProgress(renderProgress(job, domain));

    const startedAt = Date.now();
    while (job.status === 'running') {
      if (Date.now() - startedAt > GIVE_UP_AFTER_MS) {
        showResults('goodBot.check.notice', { domain });
        return;
      }
      await wait(POLL_INTERVAL_MS);
      if (run !== activeRun) return;
      job = await fetch(`${API_BASE}/scan-check?jobId=${encodeURIComponent(job.jobId)}`).then(readJson);
      if (run !== activeRun) return;
      if (job.status === 'running') showProgress(renderProgress(job, domain));
    }

    if (job.status === 'error') {
      // The scanner's own words stay in the console, not on the page.
      console.warn('Good bot scan:', job.error);
      showResults('goodBot.check.failed');
      return;
    }
    const statusDef = statusDefs.find((s) => s.code === resolveStatusCode(job));
    showResults(verdictKey(job), { domain }, renderResults(job, statusDef, domain));
    wireReportLink(domain);
  } catch (error) {
    if (run !== activeRun) return;
    console.warn('Good bot scan:', error);
    // A fetch that never got an answer is a TypeError; an answer with an error is not.
    showResults(error instanceof TypeError ? 'scanner.reach.failed' : 'goodBot.check.failed');
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const domain = siteInput.value.trim();
  if (domain) {
    runScan(domain);
  }
});

// Auto-scan if hash is present on page load
const hash = location.hash.slice(1);
if (hash) {
  siteInput.value = decodeURIComponent(hash);
  runScan(decodeURIComponent(hash));
}
