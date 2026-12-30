// Readability scan page. Messages come from the catalog (see the messages
// skill in ScanGov/skills): public/js/messages.js, field-errors.js and
// action-buttons.js load first.

function shareLink(site) {
  return `${location.origin}${location.pathname}?url=${encodeURIComponent(site)}`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function wireCopyText(site, ari, fk, info) {
  const button = document.getElementById('copy-text');
  button.addEventListener('click', async () => {
    const text = [
      'Readability scan',
      `URL: ${site}`,
      `Automated Readability Index (ARI): ${isNaN(ari) ? '--' : ari} (goal: 8 or below)`,
      `Flesch-Kincaid (FK): ${isNaN(fk) ? '--' : fk} (goal: 8 or below)`,
      `Characters: ${info.characters}`,
      `Words: ${info.words}`,
      `Sentences: ${info.sentences}`,
      `Text length: ${info.textLength}`,
      `Details: ${shareLink(site)}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      window.sgActions.say('copy.text.done', null, button);
    } catch {
      window.sgActions.say('copy.text.failed');
    }
  });
}

// A page message from the catalog in place of the results. An error takes focus.
function showMessage(resultsEl, key) {
  const el = window.sgMessages.render(key);
  resultsEl.replaceChildren(el);
  if (el.tabIndex === -1) el.focus();
}

const form = document.getElementById('readability-form');
const formSection = document.getElementById('scan-form');

function resetScan() {
  const resultsEl = document.getElementById('scan_results');
  const siteInput = document.querySelector('input[name="site"]');
  resultsEl.innerHTML = '';
  window.sgFieldErrors.clear(form);
  form.reset();
  siteInput.value = '';
  formSection.classList.remove('d-none');
  siteInput.focus();
  history.replaceState(null, '', location.pathname);
}
form.addEventListener('reset', () => {
  document.getElementById('scan_results').innerHTML = '';
  window.sgFieldErrors.clear(form);
  history.replaceState(null, '', location.pathname);
});
form.addEventListener('submit', async (event) => {
  event.preventDefault()

  const site = document.querySelector('input[name="site"]').value.trim();
  const submitButton = document.getElementById('submitbutton');
  const resultsEl = document.getElementById('scan_results');
  window.sgFieldErrors.clear(form);
  resultsEl.replaceChildren();

  if (/localhost|127\.0\.0\.1/.test(site)) {
    window.sgFieldErrors.show(form, { site: 'readability.address.invalid' });
    return;
  }

  submitButton.innerHTML = 'Checking...';
  try {
    const readabilityReq = await fetch(`https://my.scangov.com/tools/readabilityreview?url=${encodeURIComponent(site)}`);
    const readabilityInfo = await readabilityReq.json();

    // Round the way the ScanGov scan does (Math.round(ARI) <= 8 passes), so this
    // tool agrees with the public scorecards.
    const ari = Math.round(readabilityInfo.automatedReadabilityIndex);
    const fk = Math.round(readabilityInfo.fleschKincaidGrade);

    let cardClass = 'warning';
    if (ari > 9) cardClass = 'danger';
    else if (ari <= 8) cardClass = 'success';

    let fleschKCardClass = 'warning';
    if (fk > 9) fleschKCardClass = 'danger';
    else if (fk <= 8) fleschKCardClass = 'success';

    if (readabilityInfo.status === 'error' || isNaN(ari)) {
      // The scanner's own words stay in the console, not on the page.
      if (readabilityInfo.message) console.warn('Readability scan:', readabilityInfo.message);
      showMessage(resultsEl, 'readability.page.failed');
    } else {
      resultsEl.innerHTML = `
        <h2 id="readability-grade" tabindex="-1">Grade</h2>
        <div class="row">
          <div class="col-12 col-sm-12 col-md-6 col-lg-5 d-flex align-items-stretch">
            <div class="card mb-3 text-bg-${cardClass}">
              <div class="card-header">
                Automated Readability Index (ARI) <a href="https://standards.scangov.org/automated-readability-index/" class="cardlink"><svg class="fa-solid fa-circle-question" aria-hidden="true"><use href="#fas-fa-circle-question"></use></svg><span class="visually-hidden">About the Automated Readability Index</span></a>
              </div>
              <span class="card-body d-flex align-items-center justify-content-center text-decoration-none">
                <div class="display-1">${isNaN(ari) ? '--' : ari}</div>
              </span>
              <span class="card-footer cardlink">Goal: 8 (or below)</span>
            </div>
          </div>
          <div class="col-12 col-sm-12 col-md-6 col-lg-5 d-flex align-items-stretch">
            <div class="card mb-3 text-bg-${fleschKCardClass}">
              <div class="card-header">
                Flesch-Kincaid (FK) <a href="https://standards.scangov.org/flesch-kincaid/" class="cardlink"><svg class="fa-solid fa-circle-question" aria-hidden="true"><use href="#fas-fa-circle-question"></use></svg><span class="visually-hidden">About Flesch-Kincaid</span></a>
              </div>
              <span class="card-body d-flex align-items-center justify-content-center text-decoration-none">
                <div class="display-1">${isNaN(fk) ? '--' : fk}</div>
              </span>
              <span class="card-footer cardlink">Goal: 8 (or below)</span>
            </div>
          </div>
        </div>
        <h2>Page</h2>
        <ul>
          <li>URL: <a href="${escapeHtml(site)}">${escapeHtml(site)}</a></li>
          <li>Characters: ${readabilityInfo.characters}</li>
          <li>Words: ${readabilityInfo.words}</li>
          <li>Sentences: ${readabilityInfo.sentences}</li>
          <li>Text length: ${readabilityInfo.textLength}</li>
        </ul>
        <p><a href="/features/readability/">Check every page of your site</a> with ScanGov readability monitoring.</p>
        <div class="accordion mt-4">
          <div class="accordion-item">
            <h2 class="accordion-header" id="scanned-heading">
              <button class="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#scanned-collapse" aria-expanded="false" aria-controls="scanned-collapse">
                <svg class="fa-solid fa-file-lines me-2" aria-hidden="true"><use href="#fas-fa-file-lines"></use></svg>What we scanned
              </button>
            </h2>
            <div id="scanned-collapse" class="accordion-collapse collapse" aria-labelledby="scanned-heading">
              <div class="accordion-body">
                <div id="scanned-text" style="white-space: pre-line"></div>
              </div>
            </div>
          </div>
        </div>
        <div class="d-flex flex-wrap gap-2 mt-3">
          <button type="button" class="btn btn-outline-primary" id="reset-scan"><svg class="fa-solid fa-rotate-left" aria-hidden="true"><use href="#fas-fa-rotate-left"></use></svg> Reset</button>
          <button type="button" class="btn btn-outline-primary" data-action="copy-link" data-copy-value="${escapeHtml(shareLink(site))}"><svg class="fa-solid fa-link" aria-hidden="true"><use href="#fas-fa-link"></use></svg><i class="fa-solid fa-check d-none" aria-hidden="true"></i> Copy link</button>
          <button type="button" class="btn btn-outline-primary" id="copy-text"><svg class="fa-solid fa-copy" aria-hidden="true"><use href="#fas-fa-copy"></use></svg><i class="fa-solid fa-check d-none" aria-hidden="true"></i> Copy text</button>
        </div>`;
      document.getElementById('scanned-text').textContent = readabilityInfo.textContent;
      wireCopyText(site, ari, fk, readabilityInfo);
      // The form that had focus is hidden now, so focus moves to the results.
      const hadFocus = formSection.contains(document.activeElement);
      formSection.classList.add('d-none');
      if (hadFocus) document.getElementById('readability-grade').focus();
      document.getElementById('reset-scan').addEventListener('click', resetScan);
    }
  } catch (error) {
    console.warn('Readability scan:', error);
    showMessage(resultsEl, 'scanner.reach.failed');
  } finally {
    submitButton.innerHTML = 'Check';
  }
})

// A shared link carries the page in ?url=. Fill the field and run the check.
const sharedUrl = new URLSearchParams(location.search).get('url');
if (sharedUrl) {
  document.querySelector('input[name="site"]').value = sharedUrl;
  form.requestSubmit();
}
