'use strict';

let currentRun = null;
let selectedVersion = 'final';
let selectedAgentFilter = 'all';

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatStatusPill(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'APPROVED' || s === 'DONE' || s === 'OK' || s === 'VERIFIED') return `<span class="pill pill-good">${esc(s)}</span>`;
  if (s === 'WARN' || s === 'NEEDS_ATTENTION' || s === 'MEDIUM') return `<span class="pill pill-warn">${esc(s)}</span>`;
  if (s === 'FLAGGED' || s === 'HIGH' || s === 'ERROR') return `<span class="pill pill-danger">${esc(s)}</span>`;
  return `<span class="pill pill-muted">${esc(s)}</span>`;
}

function renderStages(run) {
  const strip = document.getElementById('stageStrip');
  strip.innerHTML = run.stages.map((st, idx) => `
    <div class="stage-card">
      <div class="stage-top">
        <span class="stage-name">${idx + 1}. ${esc(st.label)}</span>
        ${formatStatusPill(st.status)}
      </div>
      <div class="stage-detail">${esc(st.detail)}</div>
      <div class="stage-time">${esc(st.durationMs)} ms</div>
    </div>
  `).join('');
  document.getElementById('runMeta').textContent = `${run.brand.name} · ${run.runId} · ${new Date(run.generatedAt).toLocaleString()}`;
}

function renderKpis(run) {
  document.getElementById('modeBadge').textContent = run.mode.toUpperCase();
  document.getElementById('kpiDeliverables').textContent = `5 / 5`;
  document.getElementById('kpiToolCalls').textContent = run.toolLogSummary.totalCalls;
  document.getElementById('kpiDuration').textContent = `${run.totalDurationMs} ms total`;
  document.getElementById('kpiCatches').textContent = run.review.caughtCount;
  document.getElementById('kpiCatchesSub').textContent = `${run.review.initialPass.totalClaimsChecked} claims audited in v1`;
  document.getElementById('kpiVerdict').textContent = run.review.verdict;
  document.getElementById('kpiVerdictSub').textContent = `${run.review.finalPass.flaggedCount} remaining flags in ${run.finalPack.version}`;
  document.getElementById('tabCatchCount').textContent = run.review.caughtCount;
  document.getElementById('tabLogCount').textContent = run.toolLogSummary.totalCalls;
}

function renderPack(run) {
  const pack = selectedVersion === 'v1' ? run.draftV1 : run.finalPack;
  const hint = document.getElementById('versionHint');
  hint.textContent = selectedVersion === 'v1'
    ? 'Showing pre-review v1 draft (before Reviewer caught & remediated unsourced claims).'
    : `Showing final ${pack.version} pack (${run.review.verdict} with ${run.review.finalPass.flaggedCount} remaining flags).`;

  const socialsHtml = pack.socialPosts.map((post, idx) => {
    const charCount = post.copy.replace(/\s*\[SRC-\d+\]/g, '').trim().length;
    const isX = /^x\b/i.test(post.platform);
    return `
      <article class="asset-card">
        <div class="asset-head">
          <h3>Social #${idx + 1} · ${esc(post.platform)}</h3>
          <span class="pill ${isX && charCount > 280 ? 'pill-danger' : 'pill-muted'}">${charCount}${isX ? '/280' : ''} chars</span>
        </div>
        <p class="muted" style="margin:0 0 10px;">${esc(post.angle)}</p>
        <p class="asset-body">${esc(post.copy)}</p>
        <p class="muted" style="margin:10px 0 0;"><strong>Hashtags:</strong> ${esc((post.hashtags || []).join(' '))}</p>
      </article>
    `;
  }).join('');

  const sourcesRows = run.factSheet.sources.map((src) => `
    <tr>
      <td><code>${esc(src.id)}</code></td>
      <td><strong>${esc(src.title)}</strong><div class="muted">${esc(src.publisher)}</div></td>
      <td>${esc(src.publishedDate)}</td>
      <td>${esc(src.keyFacts.join(' · '))}</td>
    </tr>
  `).join('');

  document.getElementById('packContent').innerHTML = `
    <article class="asset-card">
      <div class="asset-head">
        <h3>Blog Draft — ${esc(pack.blog.title)}</h3>
        ${formatStatusPill(pack.version)}
      </div>
      <p class="muted" style="margin:0 0 12px;"><strong>Meta Description:</strong> ${esc(pack.blog.metaDescription)}</p>
      <p class="asset-body">${esc(pack.blog.body)}</p>
    </article>

    <div class="social-grid">${socialsHtml}</div>

    <article class="asset-card">
      <div class="asset-head">
        <h3>Newsletter — ${esc(pack.newsletter.subject)}</h3>
        ${formatStatusPill(pack.version)}
      </div>
      <p class="muted" style="margin:0 0 12px;"><strong>Preview Text:</strong> ${esc(pack.newsletter.previewText)}</p>
      <p class="asset-body">${esc(pack.newsletter.body)}</p>
    </article>

    <article class="asset-card">
      <div class="asset-head">
        <h3>Verified Sources (Researcher Fact Sheet)</h3>
        <span class="pill pill-good">${run.factSheet.sourceCount} VERIFIED</span>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>ID</th><th>Source</th><th>Date</th><th>Key Verifiable Facts</th></tr>
          </thead>
          <tbody>${sourcesRows}</tbody>
        </table>
      </div>
    </article>
  `;
}

function renderReview(run) {
  const { review, finalPack } = run;
  const catchesHtml = review.caughtClaims.length
    ? review.caughtClaims.map((c) => `
      <div class="catch-card">
        <div class="asset-head" style="margin-bottom:6px;">
          <div>
            <strong><code>${esc(c.claimId)}</code> · ${esc(c.asset)}</strong>
          </div>
          <div style="display:flex;gap:6px;">
            <span class="pill pill-danger">${esc(c.issueType)}</span>
            ${formatStatusPill(c.severity)}
          </div>
        </div>
        <div class="catch-excerpt">${esc(c.excerpt)}</div>
        <div class="muted"><strong>Why caught:</strong> ${esc(c.reason)}</div>
        <div class="muted"><strong>Fix applied:</strong> ${esc(c.suggestedFix)}</div>
      </div>
    `).join('')
    : `<p class="muted">No unsourced claims were detected in the v1 draft.</p>`;

  const finalChecksRows = review.finalPass.claimChecks.map((c) => `
    <tr>
      <td><code>${esc(c.claimId)}</code></td>
      <td>${esc(c.asset)}</td>
      <td>${formatStatusPill(c.status)}</td>
      <td>${c.citedSources.length ? c.citedSources.map((id) => `<code>${esc(id)}</code>`).join(' ') : '—'}</td>
      <td>${esc(c.excerpt)}</td>
    </tr>
  `).join('');

  document.getElementById('reviewContent').innerHTML = `
    <div class="catch-banner">
      <strong>Pass 1 (v1 Draft):</strong> Audited ${review.initialPass.totalClaimsChecked} claims — <strong>${review.caughtCount} unsourced/flawed claim(s) caught</strong>.
      ${review.revisionTriggered ? `Triggered automatic Writer revision (v1 → ${esc(finalPack.version)}).` : 'No revision needed.'}
      <br />
      <strong>Pass 2 (${esc(finalPack.version)} Final):</strong> ${review.finalPass.verifiedCount}/${review.finalPass.totalClaimsChecked} verified, <strong>${review.finalPass.flaggedCount} remaining flags</strong> → <strong>${esc(review.verdict)}</strong>.
    </div>

    <h3 style="margin-bottom:10px;">Unsourced &amp; Flawed Claims Caught in v1</h3>
    <div class="catch-list">${catchesHtml}</div>

    <h3 style="margin-bottom:10px;">Final Verification Table (${esc(finalPack.version)})</h3>
    <div class="table-wrap">
      <table>
        <thead>
          <tr><th>ID</th><th>Asset</th><th>Status</th><th>Sources</th><th>Claim Excerpt</th></tr>
        </thead>
        <tbody>${finalChecksRows}</tbody>
      </table>
    </div>
  `;
}

function renderLogs(run) {
  const rows = run.toolLogs.filter((l) => selectedAgentFilter === 'all' || l.agent === selectedAgentFilter);
  document.getElementById('logSummaryText').textContent = `Showing ${rows.length} of ${run.toolLogs.length} logged tool call(s) (${run.toolLogSummary.totalDurationMs} ms cumulative)`;
  document.getElementById('logsTableBody').innerHTML = rows.map((log) => `
    <tr>
      <td>${esc(log.step)}</td>
      <td><code>${esc(log.agent)}</code></td>
      <td><code>${esc(log.tool)}</code></td>
      <td>${formatStatusPill(log.status)}</td>
      <td>${esc(log.durationMs)}</td>
      <td>${log.sourceIds && log.sourceIds.length ? log.sourceIds.map((id) => `<code>${esc(id)}</code>`).join(' ') : '—'}</td>
      <td>
        <div>${esc(log.summary)}</div>
        <details style="margin-top:4px;">
          <summary class="muted" style="cursor:pointer;">Args JSON</summary>
          <pre style="margin:4px 0 0;font-size:11px;white-space:pre-wrap;">${esc(JSON.stringify(log.args, null, 2))}</pre>
        </details>
      </td>
    </tr>
  `).join('');
}

function renderMarkdown(run) {
  document.getElementById('markdownPreview').textContent = run.markdown || 'Markdown export not available.';
}

function renderAll(run) {
  currentRun = run;
  renderStages(run);
  renderKpis(run);
  renderPack(run);
  renderReview(run);
  renderLogs(run);
  renderMarkdown(run);
}

async function init() {
  const brandSelect = document.getElementById('brandSelect');
  const brandsRes = await fetch('/api/brands');
  const brandsData = await brandsRes.json();
  brandSelect.innerHTML = brandsData.brands
    .map((b) => `<option value="${esc(b.id)}">${esc(b.name)} — ${esc(b.industry)}</option>`)
    .join('');

  const latestRes = await fetch('/api/latest');
  const latestData = await latestRes.json();
  renderAll(latestData);

  // Tabs
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    });
  });

  // Version toggle
  document.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      selectedVersion = btn.dataset.version;
      if (currentRun) renderPack(currentRun);
    });
  });

  // Agent log filters
  document.querySelectorAll('.chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      btn.classList.add('active');
      selectedAgentFilter = btn.dataset.agent;
      if (currentRun) renderLogs(currentRun);
    });
  });

  // Copy Markdown
  document.getElementById('copyMdBtn').addEventListener('click', async () => {
    if (!currentRun || !currentRun.markdown) return;
    await navigator.clipboard.writeText(currentRun.markdown);
    const btn = document.getElementById('copyMdBtn');
    const prev = btn.textContent;
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = prev; }, 1400);
  });

  // Run pipeline form
  document.getElementById('runForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const runBtn = document.getElementById('runBtn');
    runBtn.disabled = true;
    runBtn.textContent = 'Running 4-Stage Agent...';
    try {
      const res = await fetch('/api/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brandId: brandSelect.value,
          customTheme: document.getElementById('themeInput').value.trim(),
          stressTestReviewer: document.getElementById('stressTestToggle').checked
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Run failed');
      renderAll(data);
    } catch (err) {
      alert(`Error running agent: ${err.message}`);
    } finally {
      runBtn.disabled = false;
      runBtn.textContent = 'Run Content Agent';
    }
  });
}

init().catch((err) => {
  document.getElementById('runMeta').textContent = `Failed to load dashboard: ${err.message}`;
});
