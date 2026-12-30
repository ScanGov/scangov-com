// Generated document pages (policy and RFP done): link the websites the person
// entered (?website=) to the compare tool, so they can see how those sites
// score now. The paragraph stays hidden when no website was entered.
(function () {
  const el = document.getElementById('compare-link');
  if (!el) return;
  const domains = [];
  for (const value of new URLSearchParams(location.search).getAll('website')) {
    const domain = value.trim().replace(/^[a-z]+:\/\//i, '').split(/[/?#]/)[0].toLowerCase();
    if (domain && !domains.includes(domain)) domains.push(domain);
  }
  if (!domains.length) return;
  el.querySelector('a').href = '/tools/compare/?sites=' + domains.slice(0, 4).map(encodeURIComponent).join(',');
  el.classList.remove('d-none');
})();
