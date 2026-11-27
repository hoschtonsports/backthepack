/* Back the Pack — public site
 * Public pages use ?g=slug and ?p=playerId (shareable, Facebook-friendly).
 * Private pages use #/family/<token>, #/manage/<token>, #/ad/<key> (the token never reaches a server log).
 */
(function () {
  'use strict';
  const CFG = window.BTP_CONFIG || {};
  const DEMO = !CFG.API_URL || /[?&]demo=1/.test(location.search);
  const $app = document.getElementById('app');
  const $sheet = document.getElementById('sheet');
  const SITE = location.origin + location.pathname.replace(/index\.html$/, '');

  /* ---------- helpers ---------- */
  const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => { const v = Number(n) || 0; return '$' + v.toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
  const money2 = n => '$' + (Number(n) || 0).toFixed(2);
  const pct = (a, b) => b > 0 ? Math.min(100, Math.round(a / b * 100)) : 0;
  const initials = name => String(name || '').split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase();
  const ago = iso => {
    if (!iso) return '';
    const s = (Date.now() - new Date(iso)) / 1000;
    if (s < 3600) return Math.max(1, Math.round(s / 60)) + 'm ago';
    if (s < 86400) return Math.round(s / 3600) + 'h ago';
    if (s < 86400 * 30) return Math.round(s / 86400) + 'd ago';
    return new Date(iso).toLocaleDateString();
  };
  const date = iso => iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';

  async function api(action, body) {
    if (DEMO) return window.BTP_DEMO(action, body || {});
    const res = await fetch(CFG.API_URL, { method: 'POST', body: JSON.stringify(Object.assign({ action: action }, body || {})) });
    const j = await res.json();
    if (!j.ok) throw new Error(j.error || 'Something went wrong');
    return j.data;
  }

  function toast(msg, ms) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, ms || 2600);
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('Link copied'); }
    catch (e) { prompt('Copy this link:', text); }
  }

  function busy(btn, on, label) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.innerHTML = label || 'Working…'; }
    else { btn.disabled = false; if (btn.dataset.label) btn.innerHTML = btn.dataset.label; }
  }

  function bar(raised, goal) {
    return '<div class="bar"><i style="width:' + pct(raised, goal) + '%"></i></div>' +
      '<div class="prog"><span><b>' + money(raised) + '</b> raised</span><span>' + (goal ? 'Goal ' + money(goal) : '') + '</span></div>';
  }

  function avatar(photo, name, cls) {
    return photo ? '<div class="avatar ' + (cls || '') + '" style="background-image:url(\'' + h(photo) + '\')"></div>'
                 : '<div class="avatar ' + (cls || '') + '">' + h(initials(name)) + '</div>';
  }

  function feeFor(gift, c) {
    if (!(gift > 0)) return 0;
    return Math.round(((gift + c.feeFixed) / (1 - c.feePct) - gift) * 100) / 100;
  }

  /** Shrinks a photo in the browser so uploads are fast (max 1200px JPEG). */
  function shrink(file, max) {
    max = max || 1200;
    return new Promise((resolve, reject) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => reject(new Error('Could not read that photo. Try a JPG or PNG.'));
      img.src = url;
    });
  }

  const ICON = {
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>',
    fb: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M14 8h3V4h-3c-2.8 0-4 1.8-4 4.3V10H7v4h3v8h4v-8h3l1-4h-4V8.6c0-.4.3-.6.6-.6z"/></svg>',
    text: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>',
    mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
    lock: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>'
  };

  const smsHref = (phone, body) => 'sms:' + (phone ? String(phone).replace(/[^\d+]/g, '') : '') + '?&body=' + encodeURIComponent(body);

  function shareRow(url, msg) {
    return '<div class="share">' +
      '<button data-copy="' + h(url) + '">' + ICON.link + 'Copy link</button>' +
      '<a href="https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(url) + '" target="_blank" rel="noopener">' + ICON.fb + 'Facebook</a>' +
      '<a href="' + smsHref('', msg + ' ' + url) + '">' + ICON.text + 'Text</a>' +
      '<a href="mailto:?subject=' + encodeURIComponent('Back the Pack') + '&body=' + encodeURIComponent(msg + '\n\n' + url) + '">' + ICON.mail + 'Email</a>' +
      '</div>';
  }

  document.addEventListener('click', e => {
    const c = e.target.closest('[data-copy]');
    if (c) { e.preventDefault(); copy(c.dataset.copy); }
  });

  function supporterList(list, empty) {
    if (!list || !list.length) return '<p class="empty">' + h(empty || 'Be the first to give!') + '</p>';
    return '<ul class="supporters">' + list.map(s =>
      '<li><span><span class="who">' + h(s.name) + '</span>' + (s.forName ? ' <span class="muted">for ' + h(s.forName) + '</span>' : '') +
      '</span><span class="small">' + ago(s.when) + '</span></li>').join('') + '</ul>';
  }

  function setTitle(t) { document.title = t ? t + ' · Back the Pack' : 'Back the Pack · Hoschton Huskies'; }
  function setTagline(c) { if (c && c.tagline) document.getElementById('tagline').textContent = c.tagline; }
  const demoFlag = () => DEMO ? '<div class="demo-flag">Demo mode — sample data. Add your Apps Script URL in config.js to go live.</div>' : '';
  function fail(err) {
    $app.innerHTML = '<div class="err"><img src="assets/husky.png" width="90" style="margin:0 auto 14px" alt=""><h2>Hmm.</h2><p class="muted">' + h(err.message || err) + '</p><a class="btn btn-navy" href="./">Back the Pack home</a></div>';
  }

  /* ---------- give sheet ---------- */
  function openGive(cfg, group, player) {
    if (!group.open) { toast(group.name + ' is not accepting online gifts yet.'); return; }
    const amounts = cfg.amounts && cfg.amounts.length ? cfg.amounts : [25, 50, 100, 250];
    let amount = amounts[1] || amounts[0];
    const forLine = player ? 'in honor of <b>' + h(player.name.replace(/\.$/, '')) + '</b>' : 'for <b>' + h(group.name) + '</b>';
    $sheet.innerHTML = '<div class="panel" role="dialog" aria-modal="true">' +
      '<div class="panel-head"><h2 style="color:var(--navy)">Back the Pack</h2><button class="x" data-close aria-label="Close">×</button></div>' +
      '<p class="small" style="margin:0">Your gift goes directly to <b>' + h(group.entity) + '</b> ' + forLine + '.</p>' +
      '<div class="amts">' + amounts.map(a => '<button class="amt' + (a === amount ? ' on' : '') + '" data-amt="' + a + '">$' + a + '</button>').join('') + '</div>' +
      '<label class="field"><span>Other amount</span><div class="money"><input type="number" inputmode="decimal" min="' + cfg.minGift + '" step="1" id="g-other" placeholder="Enter amount"></div></label>' +
      '<label class="check hl"><input type="checkbox" id="g-fee" checked><span><b>Cover the card fee (<span id="g-feeamt"></span>)</b><br><span class="small">So ' + h(group.name) + ' receives your full gift.</span></span></label>' +
      '<label class="field"><span>Name to show on the supporter list</span><input type="text" id="g-name" maxlength="60" placeholder="e.g. The Smith Family"></label>' +
      '<label class="check"><input type="checkbox" id="g-anon"><span>Show my gift as <b>Anonymous</b></span></label>' +
      '<label class="field"><span>Note to ' + h(player ? player.first : 'the team') + ' (optional)</span><input type="text" id="g-note" maxlength="200" placeholder="Go Huskies!"></label>' +
      '<div class="total"><span>Total</span><span id="g-total"></span></div>' +
      '<button class="btn btn-give btn-block" id="g-go" style="margin-top:14px">Secure checkout</button>' +
      '<div class="secure">' + ICON.lock + ' Secure payment by Stripe · Card, Apple Pay, Google Pay</div>' +
      (group.is501c3 ? '<p class="small" style="text-align:center;margin:8px 0 0">' + h(group.entity) + ' is a 501(c)(3) nonprofit. You\'ll get an emailed receipt.</p>' : '<p class="small" style="text-align:center;margin:8px 0 0">You\'ll get an emailed receipt.</p>') +
      '</div>';
    $sheet.hidden = false;
    document.body.style.overflow = 'hidden';
    const $o = $sheet.querySelector('#g-other'), $fee = $sheet.querySelector('#g-fee');
    function recalc() {
      const other = parseFloat($o.value);
      const gift = other > 0 ? other : amount;
      const fee = feeFor(gift, cfg);
      $sheet.querySelector('#g-feeamt').textContent = money2(fee);
      $sheet.querySelector('#g-total').textContent = money2(gift + ($fee.checked ? fee : 0));
      return gift;
    }
    recalc();
    $sheet.onclick = async e => {
      if (e.target === $sheet || e.target.closest('[data-close]')) return closeSheet();
      const a = e.target.closest('[data-amt]');
      if (a) {
        amount = Number(a.dataset.amt); $o.value = '';
        $sheet.querySelectorAll('.amt').forEach(b => b.classList.toggle('on', b === a));
        recalc(); return;
      }
      if (e.target.closest('#g-go')) {
        const gift = recalc();
        if (!(gift >= cfg.minGift)) return toast('The smallest online gift is ' + money(cfg.minGift) + '.');
        if (gift > cfg.maxGift) return toast('For gifts over ' + money(cfg.maxGift) + ', please contact the booster club.');
        const btn = e.target.closest('#g-go');
        busy(btn, true, 'Opening checkout…');
        try {
          const r = await api('checkout', {
            slug: group.slug, playerId: player ? player.id : '', amount: gift, coverFee: $fee.checked,
            anonymous: $sheet.querySelector('#g-anon').checked,
            displayName: $sheet.querySelector('#g-name').value.trim(), note: $sheet.querySelector('#g-note').value.trim()
          });
          location.href = r.url;
        } catch (err) { busy(btn, false); toast(err.message, 4000); }
      }
    };
    $o.oninput = () => { $sheet.querySelectorAll('.amt').forEach(b => b.classList.remove('on')); recalc(); };
    $fee.onchange = recalc;
  }
  function closeSheet() { $sheet.hidden = true; $sheet.innerHTML = ''; document.body.style.overflow = ''; }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$sheet.hidden) closeSheet(); });

  /* ---------- public pages ---------- */
  async function pageHome() {
    const d = await api('home');
    setTagline(d.config); setTitle('');
    const types = {};
    d.groups.forEach(g => { (types[g.type] = types[g.type] || []).push(g); });
    const order = ['Sport', 'Fine Arts', 'Club'].concat(Object.keys(types).filter(t => ['Sport', 'Fine Arts', 'Club'].indexOf(t) < 0));
    const label = { Sport: 'Athletics', 'Fine Arts': 'Fine Arts', Club: 'Clubs' };
    $app.innerHTML = demoFlag() +
      '<section class="hero"><img class="ghost" src="assets/husky-dark.png" alt="">' +
      '<h1>Back the <em>Pack</em></h1>' +
      '<p>Support Hoschton Huskies athletes, performers and clubs. Pick a team, give in honor of a student, and every dollar goes straight to that program\'s booster club.</p>' +
      '<div class="bigstat"><div><b>' + money(d.total) + '</b><span>Raised</span></div><div><b>' + d.gifts + '</b><span>Gifts</span></div><div><b>' + d.groups.length + '</b><span>Programs</span></div></div>' +
      '</section>' +
      order.filter(t => types[t]).map(t =>
        '<section class="section"><div class="section-head"><h2>' + h(label[t] || t) + '</h2></div><div class="grid">' +
        types[t].map(g =>
          '<a class="gcard" href="?g=' + encodeURIComponent(g.slug) + '">' +
          '<div class="gphoto"' + (g.photo ? ' style="background-image:url(\'' + h(g.photo) + '\')"' : '') + '>' +
          (g.photo ? '' : '<img class="mark" src="assets/husky-dark.png" alt="">') +
          '<span class="tag">' + h(g.players ? g.players + ' members' : (label[g.type] || g.type)) + '</span></div>' +
          '<div class="gbody"><h3>' + h(g.name) + '</h3><div class="small">' + h(g.entity) + '</div>' +
          bar(g.raised, g.goal) + (g.open ? '' : '<span class="badge warn">Opening soon</span>') + '</div></a>').join('') +
        '</div></section>').join('') +
      (d.groups.length ? '' : '<div class="card section"><p class="empty">Programs will appear here soon.</p></div>');
  }

  async function pageGroup(slug) {
    const d = await api('group', { slug: slug });
    const g = d.group;
    setTagline(d.config); setTitle(g.name);
    const url = SITE + '?g=' + encodeURIComponent(g.slug);
    $app.innerHTML = demoFlag() +
      '<div class="banner"' + (g.photo ? ' style="background-image:url(\'' + h(g.photo) + '\')"' : '') + '>' +
      (g.photo ? '' : '<img class="mark" src="assets/husky-dark.png" alt="">') +
      '<div class="bn-in"><div class="small">' + h(g.entity) + '</div><h1>' + h(g.name) + '</h1></div></div>' +
      '<div class="split section overlap">' +
      '<div class="stack" style="margin:0">' +
      (g.blurb ? '<div class="card"><p style="margin:0;white-space:pre-line">' + h(g.blurb) + '</p></div>' : '') +
      '<div><div class="section-head"><h2>Meet the Pack</h2><span class="small">Tap a name to give in their honor</span></div>' +
      (d.players.length ? '<div class="roster">' + d.players.map(p =>
        '<a class="pcard" href="?p=' + encodeURIComponent(p.id) + '">' + avatar(p.photo, p.name) +
        '<div class="nm">' + h(p.name) + '</div><div class="jr">' + (p.jersey ? '#' + h(p.jersey) : '&nbsp;') + '</div>' +
        '<div class="bar"><i style="width:' + pct(p.raised, p.goal) + '%"></i></div><div class="small" style="margin-top:4px">' + money(p.raised) + '</div></a>').join('') + '</div>'
        : '<div class="card"><p class="empty">Roster coming soon.</p></div>') + '</div>' +
      '</div>' +
      '<div><div class="card give-card"><h3 style="color:var(--navy)">Team goal</h3>' + bar(g.raised, g.goal) +
      '<button class="btn btn-give" id="give">Give to the team</button>' + shareRow(url, 'Help me Back the Pack for ' + g.name + '!') +
      '<h3 style="color:var(--navy);margin-top:20px">Supporters</h3>' + supporterList(d.supporters) + '</div></div>' +
      '</div>';
    document.getElementById('give').onclick = () => openGive(d.config, g, null);
  }

  async function pagePlayer(id) {
    const d = await api('player', { id: id });
    const p = d.player, g = d.group;
    setTagline(d.config); setTitle(p.name + ' · ' + g.name);
    const url = SITE + '?p=' + encodeURIComponent(p.id);
    $app.innerHTML = demoFlag() +
      '<div class="split section">' +
      '<div class="card"><div class="phero">' + avatar(p.photo, p.name, 'lg') +
      '<h1>' + h(p.name) + '</h1><div class="muted">' + (p.jersey ? '#' + h(p.jersey) + ' · ' : '') +
      '<a href="?g=' + encodeURIComponent(g.slug) + '">' + h(g.name) + '</a></div></div>' +
      (p.message ? '<div class="quote">' + h(p.message) + '</div>' :
        '<div class="quote">I\'m raising money for ' + h(g.name) + '. Every gift goes directly to ' + h(g.entity) + ' and helps our whole team. Thank you for backing the Pack!</div>') +
      '</div>' +
      '<div><div class="card give-card"><h3 style="color:var(--navy)">' + h(p.first) + '\'s goal</h3>' + bar(p.raised, p.goal) +
      '<button class="btn btn-give" id="give">Give in honor of ' + h(p.first) + '</button>' +
      shareRow(url, 'Help ' + p.first + ' Back the Pack for ' + g.name + '!') +
      '<h3 style="color:var(--navy);margin-top:20px">' + h(p.first) + '\'s Pack</h3>' + supporterList(d.supporters, 'Be the first to back ' + p.first + '!') +
      '</div></div></div>';
    document.getElementById('give').onclick = () => openGive(d.config, g, p);
  }

  function pageThanks(slug, pid) {
    setTitle('Thank you');
    const back = pid ? '?p=' + encodeURIComponent(pid) : '?g=' + encodeURIComponent(slug);
    $app.innerHTML = '<div class="thanks"><img src="assets/husky.png" alt=""><h1>Thank you for backing the Pack!</h1>' +
      '<p class="muted" style="max-width:460px;margin:12px auto 22px">Your gift went directly to the booster club. A receipt is on its way to your email. It may take a few minutes for your name to appear on the page.</p>' +
      '<div class="row" style="justify-content:center"><a class="btn btn-navy" href="' + back + '">Back to the page</a>' +
      '<button class="btn btn-ghost" data-copy="' + h(SITE + back) + '">Share the link</button></div></div>';
  }

  /* ---------- family page (private) ---------- */
  async function pageFamily(token) {
    let d = await api('family', { token: token });
    let rows = 3;
    setTagline(d.config);

    function render() {
      const p = d.player, g = d.group;
      setTitle('Finish ' + p.first + '\'s page');
      const url = SITE + '?p=' + encodeURIComponent(p.id);
      const msg = 'Hi! I\'m raising money for ' + g.name + ' at Hoschton High. Would you help me Back the Pack? ' + url;
      const done = { photo: !!p.rawPhoto, message: !!p.rawMessage, contacts: d.contacts.length > 0 };
      const phones = d.contacts.filter(c => c.phone);
      const statusBadge = s => s === 'approved' ? '<span class="badge good">Live</span>' : s === 'pending' ? '<span class="badge warn">Waiting for coach approval</span>' : s === 'rejected' ? '<span class="badge bad">Not approved — try another</span>' : '';
      $app.innerHTML = demoFlag() +
        '<div class="section"><div class="small">' + h(g.name) + ' · Private family page — don\'t share this link</div>' +
        '<h1 style="color:var(--navy);font-size:clamp(28px,6vw,40px)">Finish ' + h(p.first) + '\'s page</h1>' +
        '<div class="steps"><div class="step ' + (done.photo ? 'done' : '') + '">1 · Photo</div><div class="step ' + (done.message ? 'done' : '') + '">2 · Message</div>' +
        '<div class="step ' + (done.contacts ? 'done' : '') + '">3 · Family &amp; friends</div><div class="step">4 · Share</div></div></div>' +
        '<div class="split"><div class="stack">' +

        // 1. photo
        '<div class="card"><h2><span class="num">1</span>Photo</h2>' +
        '<p class="small" style="margin-top:0">Optional. Without one, the team photo and initials are used.</p>' +
        '<label class="check' + (p.consent ? ' hl' : '') + '"><input type="checkbox" id="f-consent"' + (p.consent ? ' checked disabled' : '') + '><span>I am ' + h(p.first) + '\'s parent or guardian and give permission for this photo and first name to appear on the public Back the Pack page.</span></label>' +
        (p.consent ? '<p class="small">Permission given by ' + h(p.consentName) + '.</p>' :
          '<label class="field"><span>Parent/guardian full name</span><input type="text" id="f-cname" maxlength="80" autocomplete="name"></label>') +
        '<div class="photo-up">' + avatar(p.rawPhoto, p.name) +
        '<div><label class="btn btn-ghost btn-sm" for="f-photo">' + (p.rawPhoto ? 'Change photo' : 'Upload photo') + '</label>' +
        '<input type="file" id="f-photo" accept="image/*" hidden><div style="margin-top:6px">' + statusBadge(p.photoStatus) + '</div></div></div></div>' +

        // 2. message
        '<div class="card"><h2><span class="num">2</span>Message &amp; goal</h2>' +
        '<label class="field"><span>Why are you raising money? (shown on the page)</span><textarea id="f-msg" maxlength="600" placeholder="This season our team is working toward…">' + h(p.rawMessage) + '</textarea></label>' +
        '<div style="margin-top:-4px">' + statusBadge(p.messageStatus) + '</div>' +
        '<label class="field"><span>Personal goal</span><div class="money"><input type="number" id="f-goal" min="50" step="25" value="' + h(p.goal) + '"></div></label>' +
        '<button class="btn btn-navy" id="f-save">Save</button></div>' +

        // 3. contacts
        '<div class="card"><h2><span class="num">3</span>Family &amp; friends</h2>' +
        '<p class="small" style="margin-top:0">People with an email get a few friendly updates from ' + h(p.first) + '\'s page, and the emails <b>stop automatically once they give</b>. Phone numbers are only used for the "Text" buttons below — we never text anyone automatically.</p>' +
        '<div id="f-rows">' + Array.from({ length: rows }).map(() =>
          '<div class="crow"><input type="text" placeholder="Name" data-k="name"><input type="email" placeholder="Email" data-k="email"><input type="tel" placeholder="Mobile (optional)" data-k="phone"></div>').join('') + '</div>' +
        '<div class="row"><button class="btn btn-ghost btn-sm" id="f-more">+ More rows</button>' +
        ('contacts' in navigator && 'select' in navigator.contacts ? '<button class="btn btn-ghost btn-sm" id="f-pick">Pick from my contacts</button>' : '') +
        '<button class="btn btn-ghost btn-sm" id="f-pastebtn">Paste a list</button></div>' +
        '<div id="f-pastebox" hidden><label class="field"><span>One person per line: name, email, phone</span><textarea id="f-paste" placeholder="Grandma Jones, grandma@email.com, 706-555-1234"></textarea></label></div>' +
        '<button class="btn btn-navy" id="f-add" style="margin-top:12px">Add to ' + h(p.first) + '\'s list</button>' +
        (d.contacts.length ? '<ul class="clist">' + d.contacts.map(c =>
          '<li><div class="grow"><b>' + h(c.name || c.email || c.phone) + '</b><div class="sub">' + h([c.email, c.phone].filter(Boolean).join(' · ')) + '</div></div>' +
          '<span class="badge ' + (c.status === 'Gave' ? 'good' : '') + '">' + h(c.status) + '</span>' +
          '<button class="x" title="Remove" data-rm="' + h(c.id) + '">×</button></li>').join('') + '</ul>' : '') + '</div>' +

        // 4. share
        '<div class="card"><h2><span class="num">4</span>Share</h2>' +
        '<p class="small" style="margin-top:0">A text from ' + h(p.first) + ' is the #1 way pages get gifts. Tap a name to open a ready-to-send text from your phone.</p>' +
        '<div class="linkbox"><input type="text" readonly value="' + h(url) + '"><button class="btn btn-navy btn-sm" data-copy="' + h(url) + '">Copy</button></div>' +
        shareRow(url, 'Help ' + p.first + ' Back the Pack for ' + g.name + '!') +
        (phones.length ? '<h3 style="color:var(--navy);margin-top:16px">Text your people</h3><div class="row" style="margin-top:8px">' +
          phones.map(c => '<a class="btn btn-ghost btn-sm" href="' + smsHref(c.phone, msg) + '">' + ICON.text.replace('<svg', '<svg width="16" height="16"') + ' ' + h(c.name || c.phone) + '</a>').join('') + '</div>' : '') +
        '</div>' +
        '</div>' +

        // sidebar
        '<div><div class="card give-card"><h3 style="color:var(--navy)">' + h(p.first) + '\'s progress</h3>' + bar(p.raised, p.goal) +
        '<a class="btn btn-ghost btn-block" style="margin-top:12px" href="' + h(url) + '" target="_blank">View public page</a>' +
        '<h3 style="color:var(--navy);margin-top:20px">Gifts in ' + h(p.first) + '\'s name</h3>' +
        (d.gifts.length ? '<ul class="supporters">' + d.gifts.map(x =>
          '<li><span><span class="who">' + h(x.name) + '</span>' + (x.note ? '<br><span class="small">“' + h(x.note) + '”</span>' : '') +
          '</span><span style="text-align:right"><b>' + money(x.amount) + '</b><br><span class="small">' + date(x.when) + '</span></span></li>').join('') + '</ul>'
          : '<p class="empty">No gifts yet — share the page to get started!</p>') +
        '</div></div></div>';
      wire();
    }

    function wire() {
      const p = d.player;
      const $c = document.getElementById('f-consent');
      document.getElementById('f-photo').onchange = async e => {
        const file = e.target.files[0]; if (!file) return;
        try {
          if (!p.consent) {
            const nm = (document.getElementById('f-cname') || {}).value || '';
            if (!$c.checked || nm.trim().length < 3) { toast('Please check the permission box and type your full name first.', 3500); e.target.value = ''; return; }
            d = await api('familySave', { token: token, consent: true, consentName: nm.trim() });
          }
          toast('Uploading…', 8000);
          d = await api('familyPhoto', { token: token, dataUrl: await shrink(file) });
          toast(d.requireApproval ? 'Photo uploaded — your coach will approve it shortly.' : 'Photo updated!');
          render();
        } catch (err) { toast(err.message, 4000); }
      };
      document.getElementById('f-save').onclick = async e => {
        busy(e.target, true, 'Saving…');
        try {
          d = await api('familySave', { token: token, message: document.getElementById('f-msg').value, goal: document.getElementById('f-goal').value });
          toast('Saved!'); render();
        } catch (err) { busy(e.target, false); toast(err.message, 4000); }
      };
      document.getElementById('f-more').onclick = () => { collectDraft(); rows += 3; render(); restoreDraft(); };
      const pick = document.getElementById('f-pick');
      if (pick) pick.onclick = async () => {
        try {
          const got = await navigator.contacts.select(['name', 'email', 'tel'], { multiple: true });
          const list = got.map(c => ({ name: (c.name || [])[0] || '', email: (c.email || [])[0] || '', phone: (c.tel || [])[0] || '' }));
          await addContacts(list);
        } catch (err) { /* user cancelled */ }
      };
      document.getElementById('f-pastebtn').onclick = () => { document.getElementById('f-pastebox').hidden = false; document.getElementById('f-paste').focus(); };
      document.getElementById('f-add').onclick = async e => {
        const list = [];
        document.querySelectorAll('#f-rows .crow').forEach(r => {
          const o = {}; r.querySelectorAll('input').forEach(i => { o[i.dataset.k] = i.value.trim(); });
          if (o.email || o.phone) list.push(o);
        });
        const pasted = (document.getElementById('f-paste') || {}).value || '';
        pasted.split(/\n+/).forEach(line => {
          if (!line.trim()) return;
          const email = (line.match(/[^\s,;<>]+@[^\s,;<>]+\.[a-z]{2,}/i) || [''])[0];
          const phone = (line.replace(email, '').match(/\+?1?[\s.-]?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/) || [''])[0];
          const name = line.replace(email, '').replace(phone, '').replace(/[,;<>\t]+/g, ' ').trim();
          if (email || phone) list.push({ name: name, email: email, phone: phone });
        });
        if (!list.length) return toast('Add at least one email or phone number.');
        busy(e.target, true, 'Adding…');
        try { await addContacts(list); } catch (err) { busy(e.target, false); toast(err.message, 4000); }
      };
      document.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => {
        if (!confirm('Remove this person from the list?')) return;
        try { d = await api('removeContact', { token: token, contactId: b.dataset.rm }); render(); } catch (err) { toast(err.message); }
      });
    }

    let draft = [];
    function collectDraft() { draft = [...document.querySelectorAll('#f-rows input')].map(i => i.value); }
    function restoreDraft() { document.querySelectorAll('#f-rows input').forEach((i, n) => { if (draft[n]) i.value = draft[n]; }); }

    async function addContacts(list) {
      const r = await api('addContacts', { token: token, contacts: list });
      d = r; rows = 3;
      toast(r.added + ' added' + (r.skipped ? ' · ' + r.skipped + ' skipped (duplicate or missing info)' : ''), 3500);
      render();
    }
    render();
  }

  /* ---------- coach / booster manager (private) ---------- */
  async function pageManage(token) {
    let d = await api('manage', { token: token });
    let tab = 'overview';
    setTagline(d.config);

    function render() {
      const g = d.group;
      setTitle('Manage ' + g.name);
      const pending = d.players.filter(p => p.photoStatus === 'pending' || p.messageStatus === 'pending');
      const started = d.players.filter(p => p.started).length;
      const hoursLeft = Math.ceil((d.pushCooldownHours * 3600000 - (Date.now() - d.lastPush)) / 3600000);
      const canPush = !d.lastPush || hoursLeft <= 0;
      const tabs = [['overview', 'Overview'], ['roster', 'Roster (' + d.players.length + ')'], ['approve', 'Approvals' + (pending.length ? ' (' + pending.length + ')' : '')], ['gifts', 'Gifts (' + d.gifts.length + ')'], ['settings', 'Settings']];
      let body = '';
      if (tab === 'overview') {
        body = '<div class="tiles"><div class="tile"><b>' + money(g.raised) + '</b><span>Raised' + (g.goal ? ' of ' + money(g.goal) : '') + '</span></div>' +
          '<div class="tile"><b>' + d.gifts.length + '</b><span>Gifts</span></div>' +
          '<div class="tile"><b>' + started + '/' + d.players.length + '</b><span>Families started</span></div>' +
          '<div class="tile"><b>' + d.stats.contacts + '</b><span>Contacts</span></div>' +
          '<div class="tile"><b>' + d.stats.emailed + '</b><span>Emailed</span></div>' +
          '<div class="tile"><b>' + d.stats.gave + '</b><span>Contacts who gave</span></div></div>' +
          '<div class="card section"><h2>Stripe</h2>' +
          (g.connected ? '<p class="alert good">✅ Connected. Gifts deposit straight into ' + h(g.entity) + '\'s bank account. Your treasurer manages payouts and receipts in your own Stripe dashboard.</p>'
            : '<p>Connect ' + h(g.entity) + '\'s Stripe account to start accepting gifts. Your treasurer signs in (or creates a free account) with the club\'s EIN and bank info — that information goes only to Stripe.</p>' +
              (g.connectUrl ? '<a class="btn btn-give" href="' + h(g.connectUrl) + '">Connect with Stripe</a>' : '<p class="alert warn">Stripe isn\'t set up on the platform yet. Contact the athletic director.</p>')) + '</div>' +
          '<div class="card section"><h2>Get families going</h2>' +
          '<p class="small">Each family gets a private link to add a photo, a message, and their family &amp; friends list.</p>' +
          '<div class="row"><button class="btn btn-navy" id="m-invite">Email families who haven\'t started</button>' +
          '<button class="btn btn-ghost" data-copy="' + h(g.publicLink) + '">Copy team page link</button></div></div>' +
          '<div class="card section"><h2>Push an email round</h2>' +
          '<p class="small">Sends one update to every contact on the team list who hasn\'t given or unsubscribed. Automatic reminders already go out on a schedule — use this for a big push (game week, last week of the campaign). Limit: once every ' + d.pushCooldownHours + ' hours.</p>' +
          '<button class="btn btn-navy" id="m-push"' + (canPush && g.connected ? '' : ' disabled') + '>' + (canPush ? 'Send email round' : 'Available in ~' + hoursLeft + ' hrs') + '</button></div>';
      } else if (tab === 'roster') {
        body = '<div class="card"><h2>Add players / members</h2>' +
          '<p class="small">Copy rows from a spreadsheet and paste them here. Columns: <b>First, Last, Jersey, Grade, Parent email</b> (jersey/grade/email optional).</p>' +
          '<textarea id="m-roster" placeholder="Jordan&#9;Smith&#9;12&#9;10&#9;parent@email.com"></textarea>' +
          '<button class="btn btn-navy" id="m-addroster" style="margin-top:10px">Add to roster</button></div>' +
          '<div class="card section"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Name</th><th>#</th><th>Status</th><th class="num">Raised</th><th>Family link</th><th></th></tr></thead><tbody>' +
          d.players.map(p => '<tr><td><b>' + h(p.first + ' ' + p.last) + '</b><div class="small">' + h(p.parentEmail || 'no parent email') + '</div></td><td>' + h(p.jersey) + '</td>' +
            '<td>' + (p.started ? '<span class="badge good">Started</span>' : '<span class="badge">Not started</span>') + ' <span class="small">' + p.contacts + ' contacts</span></td>' +
            '<td class="num">' + money(p.raised) + '</td>' +
            '<td><div class="row" style="gap:6px"><button class="btn btn-ghost btn-sm" data-copy="' + h(p.familyLink) + '">Copy</button><a class="btn btn-ghost btn-sm" href="' + h(p.familyLink) + '" target="_blank">Open</a></div></td>' +
            '<td><button class="x" title="Remove" data-rmp="' + h(p.id) + '">×</button></td></tr>').join('') +
          '</tbody></table></div>' + (d.players.length ? '' : '<p class="empty">No players yet.</p>') +
          '<p class="small">Tip: you can open any family link yourself to add contacts for a player.</p></div>';
      } else if (tab === 'approve') {
        body = '<div class="card"><h2>Waiting for approval</h2>' + (pending.length ? pending.map(p =>
          (p.photoStatus === 'pending' ? '<div class="approve"><img src="' + h(p.photo) + '" alt=""><div class="grow" style="flex:1"><b>' + h(p.first + ' ' + p.last) + '</b> — photo<div class="row" style="margin-top:8px"><button class="btn btn-navy btn-sm" data-ap="' + h(p.id) + '" data-f="photo" data-v="1">Approve</button><button class="btn btn-ghost btn-sm" data-ap="' + h(p.id) + '" data-f="photo" data-v="0">Reject</button></div></div></div>' : '') +
          (p.messageStatus === 'pending' ? '<div class="approve"><div style="flex:1"><b>' + h(p.first + ' ' + p.last) + '</b> — message<div class="quote" style="margin-top:8px">' + h(p.message) + '</div><div class="row" style="margin-top:8px"><button class="btn btn-navy btn-sm" data-ap="' + h(p.id) + '" data-f="message" data-v="1">Approve</button><button class="btn btn-ghost btn-sm" data-ap="' + h(p.id) + '" data-f="message" data-v="0">Reject</button></div></div></div>' : '')
        ).join('') : '<p class="empty">Nothing waiting. 🎉</p>') + '</div>';
      } else if (tab === 'gifts') {
        body = '<div class="card"><div class="row" style="justify-content:space-between"><h2>Gifts</h2><button class="btn btn-ghost btn-sm" id="m-csv">Download CSV</button></div>' +
          '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Donor</th><th>For</th><th class="num">Gift</th><th class="num">Fee covered</th></tr></thead><tbody>' +
          d.gifts.map(x => '<tr><td>' + date(x.when) + (x.test ? ' <span class="badge warn">test</span>' : '') + '</td><td><b>' + h(x.name || '—') + '</b>' + (x.anonymous ? ' <span class="badge">anon</span>' : '') + '<div class="small">' + h(x.email) + '</div>' + (x.note ? '<div class="small">“' + h(x.note) + '”</div>' : '') + '</td><td>' + h(x.player) + '</td><td class="num">' + money2(x.amount) + '</td><td class="num">' + money2(x.fee) + '</td></tr>').join('') +
          '</tbody></table></div>' + (d.gifts.length ? '' : '<p class="empty">No gifts yet.</p>') +
          '<p class="small">Donor emails are visible to your booster club only. Official receipts and payouts live in your Stripe dashboard.</p></div>';
      } else if (tab === 'settings') {
        body = '<div class="card"><h2>Team page</h2>' +
          '<div class="photo-up"><div class="gphoto" style="width:200px;border-radius:12px;' + (g.photo ? 'background-image:url(\'' + h(g.photo) + '\')' : '') + '">' + (g.photo ? '' : '<img class="mark" src="assets/husky-dark.png" alt="">') + '</div>' +
          '<div><label class="btn btn-ghost btn-sm" for="m-tphoto">Upload team photo</label><input type="file" id="m-tphoto" accept="image/*" hidden><p class="small">Wide photos work best.</p></div></div>' +
          '<label class="field"><span>About the program (shown on the team page)</span><textarea id="m-blurb" maxlength="800">' + h(g.blurb) + '</textarea></label>' +
          '<label class="field"><span>Team goal</span><div class="money"><input type="number" id="m-goal" value="' + h(g.goal || '') + '"></div></label>' +
          '<h3 style="color:var(--navy);margin-top:14px">Emails</h3>' +
          '<label class="field"><span>"From" name (default: "Jordan via ' + h(g.name) + '")</span><input type="text" id="m-sender" maxlength="60" value="' + h(g.senderName) + '" placeholder="' + h(g.name) + ' Boosters"></label>' +
          '<label class="field"><span>Replies go to (booster club email)</span><input type="email" id="m-reply" value="' + h(g.replyTo) + '" placeholder="boosters@gmail.com"></label>' +
          '<button class="btn btn-navy" id="m-save">Save settings</button></div>';
      }
      $app.innerHTML = demoFlag() + '<div class="section"><div class="small">Manager · private link — don\'t share publicly</div>' +
        '<h1 style="color:var(--navy);font-size:clamp(28px,6vw,40px)">' + h(g.name) + '</h1>' +
        '<div class="row"><a class="btn btn-ghost btn-sm" href="' + h(g.publicLink) + '" target="_blank">View team page</a>' +
        (g.connected ? '<span class="badge good">Stripe connected</span>' : '<span class="badge warn">Stripe not connected</span>') + '</div></div>' +
        '<div class="tabs">' + tabs.map(t => '<button class="tab' + (t[0] === tab ? ' on' : '') + '" data-tab="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>' +
        '<div class="section">' + body + '</div>';
      wire();
    }

    async function act(btn, action, extra, okMsg) {
      busy(btn, true);
      try {
        const r = await api(action, Object.assign({ token: token }, extra || {}));
        d = r; render();
        if (okMsg) toast(typeof okMsg === 'function' ? okMsg(r) : okMsg, 3500);
      } catch (err) { busy(btn, false); toast(err.message, 4500); }
    }

    function wire() {
      document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; render(); });
      const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
      on('m-invite', e => { if (confirm('Email the private link to every family that hasn\'t started their page?')) act(e.target, 'manageEmailFamilies', { onlyUnfinished: true }, r => r.sent + ' families emailed'); });
      on('m-push', e => { if (confirm('Send an email round to everyone on the team list who hasn\'t given yet?')) act(e.target, 'managePush', {}, r => r.result.sent + ' emails sent'); });
      on('m-addroster', e => {
        const rows = document.getElementById('m-roster').value.split(/\n+/).map(l => l.split(/\t|,/).map(s => s.trim())).filter(c => c[0] && c[1])
          .filter(c => !/^first/i.test(c[0])).map(c => ({ first: c[0], last: c[1], jersey: c[2] || '', grade: c[3] || '', parentEmail: c[4] || '' }));
        if (!rows.length) return toast('Paste at least one row with a first and last name.');
        act(e.target, 'manageRoster', { rows: rows }, r => r.added + ' added');
      });
      document.querySelectorAll('[data-rmp]').forEach(b => b.onclick = () => { if (confirm('Remove this player from the roster?')) act(b, 'manageRemovePlayer', { playerId: b.dataset.rmp }, 'Removed'); });
      document.querySelectorAll('[data-ap]').forEach(b => b.onclick = () => act(b, 'manageApprove', { playerId: b.dataset.ap, field: b.dataset.f, approve: b.dataset.v === '1' }, b.dataset.v === '1' ? 'Approved' : 'Rejected'));
      on('m-save', e => act(e.target, 'manageSaveGroup', { blurb: document.getElementById('m-blurb').value, goal: document.getElementById('m-goal').value, senderName: document.getElementById('m-sender').value, replyTo: document.getElementById('m-reply').value }, 'Saved'));
      const tp = document.getElementById('m-tphoto');
      if (tp) tp.onchange = async e => { const f = e.target.files[0]; if (!f) return; toast('Uploading…', 8000); act(null, 'manageTeamPhoto', { dataUrl: await shrink(f, 1600) }, 'Team photo updated'); };
      on('m-csv', () => downloadCsv(d.group.slug + '-gifts.csv', [['Date', 'Donor', 'Email', 'For', 'Gift', 'Fee covered', 'Anonymous', 'Note', 'Test']]
        .concat(d.gifts.map(x => [date(x.when), x.name, x.email, x.player, x.amount, x.fee, x.anonymous ? 'yes' : '', x.note, x.test ? 'yes' : '']))));
    }
    render();
  }

  function downloadCsv(name, rows) {
    const csv = rows.map(r => r.map(v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"').join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = name; a.click();
  }

  /* ---------- athletic director dashboard (private) ---------- */
  async function pageAdmin(key) {
    let d = await api('admin', { key: key });
    setTagline(d.config);
    function render() {
      setTitle('AD Dashboard');
      const total = d.groups.reduce((s, g) => s + g.raised, 0), gifts = d.groups.reduce((s, g) => s + g.gifts, 0);
      const live = d.groups.filter(g => g.active), connected = live.filter(g => g.connected).length;
      const fees = d.recent.reduce((s, r) => s + r.fee, 0);
      $app.innerHTML = demoFlag() + '<div class="section"><div class="small">Athletic Director · private</div>' +
        '<h1 style="color:var(--navy);font-size:clamp(28px,6vw,40px)">Back the Pack dashboard</h1></div>' +
        (d.stripeReady ? '' : '<div class="alert warn">Stripe keys are not set yet (STRIPE_SECRET_KEY and STRIPE_CLIENT_ID in Script Properties).</div>') +
        (d.emailReady ? '' : '<div class="alert info">Email is using the Google account fallback (about 100/day). Add BREVO_API_KEY + FROM_EMAIL for full volume.</div>') +
        '<div class="tiles section"><div class="tile"><b>' + money(total) + '</b><span>Raised, all programs</span></div>' +
        '<div class="tile"><b>' + gifts + '</b><span>Gifts</span></div>' +
        '<div class="tile"><b>' + connected + '/' + live.length + '</b><span>Programs connected</span></div>' +
        '<div class="tile"><b>' + money(fees) + '</b><span>Fees covered by donors (recent)</span></div>' +
        '<div class="tile"><b>' + d.emailsToday + '/' + d.emailCap + '</b><span>Emails today</span></div></div>' +
        '<div class="card section"><div class="row" style="justify-content:space-between"><h2>Programs</h2><div class="row"><button class="btn btn-ghost btn-sm" id="a-sync">Sync gifts now</button><button class="btn btn-ghost btn-sm" id="a-csv">Download CSV</button></div></div>' +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Program</th><th>Stripe</th><th class="num">Members</th><th class="num">Contacts</th><th class="num">Gifts</th><th class="num">Raised</th><th>Manager link</th><th>Show</th></tr></thead><tbody>' +
        d.groups.map(g => '<tr' + (g.active ? '' : ' style="opacity:.5"') + '><td><b><a href="' + h(g.publicLink) + '" target="_blank">' + h(g.name) + '</a></b><div class="small">' + h(g.type) + ' · ' + h(g.entity) + (g.is501c3 ? ' · 501(c)(3)' : '') + '</div></td>' +
          '<td>' + (g.connected ? '<span class="badge good">Connected</span>' : '<span class="badge warn">Not yet</span>') + '</td>' +
          '<td class="num">' + g.players + '</td><td class="num">' + g.contacts + '</td><td class="num">' + g.gifts + '</td>' +
          '<td class="num"><b>' + money(g.raised) + '</b>' + (g.goal ? '<div class="small">of ' + money(g.goal) + '</div>' : '') + '</td>' +
          '<td><div class="row" style="gap:6px"><button class="btn btn-ghost btn-sm" data-copy="' + h(g.manageLink) + '">Copy</button><a class="btn btn-ghost btn-sm" href="' + h(g.manageLink) + '" target="_blank">Open</a></div></td>' +
          '<td><input type="checkbox" data-act="' + h(g.id) + '"' + (g.active ? ' checked' : '') + ' title="Show on public site"></td></tr>').join('') +
        '</tbody></table></div>' + (d.groups.length ? '' : '<p class="empty">No programs yet — add one below.</p>') + '</div>' +
        '<div class="card section"><h2>Add a program</h2>' +
        '<div class="crow" style="grid-template-columns:1fr 1fr"><input type="text" id="a-name" placeholder="Program name (e.g. Football)" style="grid-column:auto">' +
        '<select id="a-type"><option>Sport</option><option>Fine Arts</option><option>Club</option></select></div>' +
        '<div class="crow" style="grid-template-columns:1fr 1fr"><input type="text" id="a-entity" placeholder="Legal name (e.g. Hoschton Football Booster Club, Inc.)" style="grid-column:auto">' +
        '<div class="money"><input type="number" id="a-goal" placeholder="Team goal"></div></div>' +
        '<label class="check"><input type="checkbox" id="a-501"><span>This organization is a registered 501(c)(3) (gifts are tax-deductible)</span></label>' +
        '<button class="btn btn-navy" id="a-add">Add program</button>' +
        '<p class="small">Booster clubs only — school activity accounts (school clubs, school Fine Arts funds) must use School Window.</p></div>' +
        '<div class="card section"><h2>Recent gifts</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Program</th><th>For</th><th>Donor</th><th class="num">Gift</th></tr></thead><tbody>' +
        d.recent.map(r => '<tr><td>' + date(r.when) + (r.test ? ' <span class="badge warn">test</span>' : '') + '</td><td>' + h(r.group) + '</td><td>' + h(r.player || 'Team') + '</td><td>' + h(r.name) + '</td><td class="num">' + money2(r.amount) + '</td></tr>').join('') +
        '</tbody></table></div>' + (d.recent.length ? '' : '<p class="empty">No gifts yet.</p>') + '</div>';
      wire();
    }
    async function act(btn, action, extra, msg) {
      busy(btn, true);
      try { d = await api(action, Object.assign({ key: key }, extra || {})); render(); if (msg) toast(typeof msg === 'function' ? msg(d) : msg); }
      catch (err) { busy(btn, false); toast(err.message, 4500); }
    }
    function wire() {
      document.getElementById('a-sync').onclick = e => act(e.target, 'adminSync', {}, r => (r.synced || 0) + ' new gifts pulled from Stripe');
      document.getElementById('a-add').onclick = e => {
        const name = document.getElementById('a-name').value.trim();
        if (!name) return toast('Enter a program name.');
        act(e.target, 'adminAddGroup', { name: name, type: document.getElementById('a-type').value, entity: document.getElementById('a-entity').value.trim(),
          goal: document.getElementById('a-goal').value, is501c3: document.getElementById('a-501').checked }, name + ' added — copy its manager link');
      };
      document.querySelectorAll('[data-act]').forEach(cb => cb.onchange = () => act(null, 'adminUpdateGroup', { groupId: cb.dataset.act, active: cb.checked }, cb.checked ? 'Showing on site' : 'Hidden from site'));
      document.getElementById('a-csv').onclick = () => downloadCsv('back-the-pack-programs.csv', [['Program', 'Type', 'Organization', '501c3', 'Stripe', 'Members', 'Contacts', 'Gifts', 'Raised', 'Goal']]
        .concat(d.groups.map(g => [g.name, g.type, g.entity, g.is501c3 ? 'yes' : '', g.connected ? 'yes' : 'no', g.players, g.contacts, g.gifts, g.raised, g.goal])));
    }
    render();
  }

  /* ---------- router ---------- */
  async function route() {
    const q = new URLSearchParams(location.search);
    const hash = location.hash.replace(/^#\/?/, '').split('/');
    try {
      if (hash[0] === 'family' && hash[1]) return await pageFamily(hash[1]);
      if (hash[0] === 'manage' && hash[1]) return await pageManage(hash[1]);
      if (hash[0] === 'ad' && hash[1]) return await pageAdmin(hash[1]);
      if (q.get('thanks')) return pageThanks(q.get('thanks'), q.get('p'));
      if (q.get('p')) return await pagePlayer(q.get('p'));
      if (q.get('g')) return await pageGroup(q.get('g'));
      if (hash[0] === 'p' && hash[1]) return await pagePlayer(hash[1]);
      if (hash[0] === 'g' && hash[1]) return await pageGroup(hash[1]);
      return await pageHome();
    } catch (err) { fail(err); }
  }
  window.addEventListener('hashchange', route);
  route();
})();
