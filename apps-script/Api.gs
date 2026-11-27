/**
 * Hoschton Giving — Api.gs
 * The public site (GitHub/Cloudflare) talks to this web app with POST requests.
 * Deploy: Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone.
 */

function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.code && p.state) return oauthCallback_(p);
    if (p.error && p.state) return htmlMsg_('Stripe connection was cancelled.', siteUrl_() + '/#/manage/' + p.state);
    if (p.action === 'unsub') return unsubscribe_(p);
    return json_({ ok: true, service: 'Back the Pack API' });
  } catch (err) {
    return htmlMsg_('Something went wrong: ' + err.message);
  }
}

function doPost(e) {
  let body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (_) { /* bad JSON */ }
  try {
    const fn = actions_()[body.action];
    if (!fn) throw new Error('Unknown request');
    return json_({ ok: true, data: fn(body) });
  } catch (err) {
    return json_({ ok: false, error: err.message });
  }
}

function actions_() {
  return {
    // public
    home: apiHome_, group: apiGroup_, player: apiPlayer_, checkout: apiCheckout_,
    // family (private link)
    family: apiFamily_, familySave: apiFamilySave_, familyPhoto: apiFamilyPhoto_, addContacts: apiAddContacts_,
    removeContact: apiRemoveContact_,
    // coach / booster (private link)
    manage: apiManage_, manageSaveGroup: apiManageSaveGroup_, manageTeamPhoto: apiManageTeamPhoto_,
    manageRoster: apiManageRoster_, manageApprove: apiManageApprove_, managePush: apiManagePush_,
    manageEmailFamilies: apiManageEmailFamilies_, manageRemovePlayer: apiManageRemovePlayer_,
    // athletic director
    admin: apiAdmin_, adminAddGroup: apiAdminAddGroup_, adminUpdateGroup: apiAdminUpdateGroup_, adminSync: apiAdminSync_
  };
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function htmlMsg_(msg, link) {
  const html = '<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
    '<body style="font-family:Arial,sans-serif;background:#13284A;color:#fff;display:flex;min-height:90vh;align-items:center;justify-content:center;text-align:center;padding:20px">' +
    '<div style="max-width:440px"><div style="font-size:26px;font-weight:bold;letter-spacing:2px;margin-bottom:16px">BACK THE PACK</div>' +
    '<p style="font-size:17px;line-height:1.5">' + esc_(msg) + '</p>' +
    (link ? '<p><a target="_top" href="' + esc_(link) + '" style="display:inline-block;margin-top:12px;background:#7BADD5;color:#13284A;padding:12px 24px;border-radius:999px;font-weight:bold;text-decoration:none">Continue</a></p>' : '') +
    '</div></body></html>';
  return HtmlService.createHtmlOutput(html).setTitle('Back the Pack').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ---------- shared shapes ---------- */

function displayName_(p) {
  const last = String(p.LastName || '').trim();
  return String(p.FirstName || '').trim() + (last ? ' ' + (settingBool_('SHOW_LAST_NAME', false) ? last : last[0] + '.') : '');
}

function publicGroup_(g, raised) {
  return {
    slug: g.Slug, name: g.Name, type: g.Type || 'Sport', entity: g.EntityName || g.Name,
    is501c3: truthy_(g.Is501c3), goal: Number(g.Goal) || 0, raised: raised || 0,
    photo: g.TeamPhotoUrl || '', blurb: g.Blurb || '', open: !!g.StripeAccountId
  };
}

function publicPlayer_(p, raised) {
  return {
    id: p.PlayerId, name: displayName_(p), first: p.FirstName, jersey: p.Jersey || '',
    photo: publicPhoto_(p), message: p.MessageStatus === 'approved' ? (p.Message || '') : '',
    goal: Number(p.Goal) || settingNum_('DEFAULT_PLAYER_GOAL', 500), raised: raised || 0
  };
}

function supporters_(filterFn, players) {
  return rows_('Donations').filter(filterFn)
    .sort((a, b) => new Date(b.Created) - new Date(a.Created)).slice(0, 60)
    .map(d => ({
      name: truthy_(d.Anonymous) ? 'Anonymous' : (d.DonorName || 'A Pack supporter'),
      forName: d.PlayerId && players && players[d.PlayerId] ? displayName_(players[d.PlayerId]) : '',
      when: iso_(d.Created)
    }));
}

function config_() {
  return {
    org: setting_('ORG_NAME', 'Back the Pack'), tagline: setting_('TAGLINE', ''),
    feePct: settingNum_('FEE_PERCENT', 0.029), feeFixed: settingNum_('FEE_FIXED', 0.30),
    minGift: settingNum_('MIN_GIFT', 10), maxGift: settingNum_('MAX_GIFT', 10000),
    amounts: String(setting_('SUGGESTED_AMOUNTS', '25,50,100,250')).split(',').map(Number).filter(Boolean)
  };
}

function activeGroup_(slug) {
  const g = find_('Groups', 'Slug', slug);
  if (!g || !truthy_(g.Active)) throw new Error('That page was not found.');
  return g;
}

/* ---------- public ---------- */

function apiHome_() {
  const r = raisedMaps_();
  const counts = {};
  rows_('Players').forEach(p => { if (truthy_(p.Active)) counts[p.GroupId] = (counts[p.GroupId] || 0) + 1; });
  const groups = rows_('Groups').filter(g => truthy_(g.Active))
    .sort((a, b) => (Number(a.SortOrder) || 99) - (Number(b.SortOrder) || 99) || String(a.Name).localeCompare(b.Name))
    .map(g => Object.assign(publicGroup_(g, r.byGroup[g.GroupId]), { players: counts[g.GroupId] || 0 }));
  const total = groups.reduce((s, g) => s + g.raised, 0);
  return { config: config_(), groups: groups, total: total, gifts: rows_('Donations').length };
}

function apiGroup_(b) {
  const g = activeGroup_(b.slug), r = raisedMaps_(), players = {};
  const list = rows_('Players').filter(p => p.GroupId === g.GroupId && truthy_(p.Active))
    .sort((a, b2) => String(a.LastName).localeCompare(b2.LastName))
    .map(p => { players[p.PlayerId] = p; return publicPlayer_(p, r.byPlayer[p.PlayerId]); });
  return {
    config: config_(), group: publicGroup_(g, r.byGroup[g.GroupId]), players: list,
    supporters: supporters_(d => d.GroupId === g.GroupId, players)
  };
}

function apiPlayer_(b) {
  const p = find_('Players', 'PlayerId', b.id);
  if (!p || !truthy_(p.Active)) throw new Error('That page was not found.');
  const g = find_('Groups', 'GroupId', p.GroupId);
  if (!g || !truthy_(g.Active)) throw new Error('That page was not found.');
  const r = raisedMaps_();
  return {
    config: config_(), group: publicGroup_(g, r.byGroup[g.GroupId]),
    player: publicPlayer_(p, r.byPlayer[p.PlayerId]),
    supporters: supporters_(d => d.PlayerId === p.PlayerId)
  };
}

function apiCheckout_(b) {
  const g = activeGroup_(b.slug);
  let player = null;
  if (b.playerId) {
    player = find_('Players', 'PlayerId', b.playerId);
    if (!player || player.GroupId !== g.GroupId) throw new Error('Player not found.');
  }
  const gift = Math.round(Number(b.amount) * 100) / 100;
  if (!(gift >= settingNum_('MIN_GIFT', 10))) throw new Error('The smallest online gift is ' + money_(settingNum_('MIN_GIFT', 10)) + '.');
  if (gift > settingNum_('MAX_GIFT', 10000)) throw new Error('For gifts over ' + money_(settingNum_('MAX_GIFT', 10000)) + ', please contact the booster club directly.');
  return { url: createCheckout_(g, player, gift, !!b.coverFee,
                                 { anonymous: !!b.anonymous, displayName: b.displayName, note: b.note }) };
}

/* ---------- family (private link) ---------- */

function familyPlayer_(token) {
  const p = token && find_('Players', 'FamilyToken', token);
  if (!p || !truthy_(p.Active)) throw new Error('This family link is not valid. Ask your coach for a new one.');
  return p;
}

function apiFamily_(b) {
  const p = familyPlayer_(b.token), g = find_('Groups', 'GroupId', p.GroupId), r = raisedMaps_();
  const gifts = rows_('Donations').filter(d => d.PlayerId === p.PlayerId)
    .sort((a, c) => new Date(c.Created) - new Date(a.Created))
    .map(d => ({ name: truthy_(d.Anonymous) ? 'Anonymous' : (d.DonorName || 'A supporter'), amount: Number(d.Gift) || 0,
                 note: d.Note || '', when: iso_(d.Created) }));
  const contacts = rows_('Contacts').filter(c => c.PlayerId === p.PlayerId).map(c => ({
    id: c.ContactId, name: c.Name, email: c.Email, phone: c.Phone,
    status: truthy_(c.Donated) ? 'Gave' : truthy_(c.Unsubscribed) ? 'Unsubscribed' : (Number(c.DripStep) ? 'Emailed ' + c.DripStep + 'x' : (c.Email ? 'Queued' : 'Text only'))
  }));
  return {
    config: config_(), group: publicGroup_(g, r.byGroup[g.GroupId]),
    player: Object.assign(publicPlayer_(p, r.byPlayer[p.PlayerId]), {
      firstName: p.FirstName, lastName: p.LastName, rawMessage: p.Message || '', messageStatus: p.MessageStatus || '',
      rawPhoto: p.PhotoUrl || '', photoStatus: p.PhotoStatus || '', consent: truthy_(p.Consent), consentName: p.ConsentName || ''
    }),
    gifts: gifts, contacts: contacts, requireApproval: settingBool_('REQUIRE_APPROVAL', true)
  };
}

function apiFamilySave_(b) {
  const p = familyPlayer_(b.token), patch = {};
  const approve = !settingBool_('REQUIRE_APPROVAL', true);
  if (b.message !== undefined) {
    const msg = String(b.message).trim().slice(0, 600);
    if (msg !== String(p.Message || '')) { patch.Message = msg; patch.MessageStatus = msg ? (approve ? 'approved' : 'pending') : ''; }
  }
  if (b.goal !== undefined) {
    const goal = Math.round(Number(b.goal));
    if (goal >= 50 && goal <= 50000) patch.Goal = goal;
  }
  if (b.consent && String(b.consentName || '').trim().length >= 3) {
    patch.Consent = true; patch.ConsentName = String(b.consentName).trim().slice(0, 80); patch.ConsentAt = new Date();
  }
  if (b.consent === false) { patch.Consent = false; }
  if (Object.keys(patch).length) update_('Players', p._row, patch);
  return apiFamily_(b);
}

function apiFamilyPhoto_(b) {
  const p = familyPlayer_(b.token);
  if (!truthy_(p.Consent)) throw new Error('A parent or guardian needs to check the photo permission box first.');
  const url = savePhoto_(b.dataUrl, 'player-' + p.PlayerId + '-' + Date.now());
  update_('Players', p._row, { PhotoUrl: url, PhotoStatus: settingBool_('REQUIRE_APPROVAL', true) ? 'pending' : 'approved' });
  return apiFamily_(b);
}

function apiAddContacts_(b) {
  let p, addedBy;
  if (b.token) { p = familyPlayer_(b.token); addedBy = 'family'; }
  else {
    const g = manageGroup_(b.manageToken);
    p = find_('Players', 'PlayerId', b.playerId);
    if (!p || p.GroupId !== g.GroupId) throw new Error('Player not found.');
    addedBy = 'coach';
  }
  const existing = rows_('Contacts').filter(c => c.PlayerId === p.PlayerId);
  if (existing.length >= 150) throw new Error('This page already has the maximum number of contacts.');
  const haveEmail = {}, havePhone = {};
  existing.forEach(c => { if (c.Email) haveEmail[String(c.Email).toLowerCase()] = 1; if (c.Phone) havePhone[c.Phone] = 1; });
  const fresh = [];
  let skipped = 0;
  (b.contacts || []).slice(0, 100).forEach(x => {
    const email = cleanEmail_(x.email), phone = cleanPhone_(x.phone);
    if ((!email && !phone) || (email && haveEmail[email]) || (!email && havePhone[phone])) { skipped++; return; }
    if (email) haveEmail[email] = 1; if (phone) havePhone[phone] = 1;
    fresh.push({ ContactId: newId_('c'), PlayerId: p.PlayerId, GroupId: p.GroupId, Name: String(x.name || '').trim().slice(0, 60),
                 Email: email, Phone: phone, AddedBy: addedBy, Unsubscribed: false, Donated: false, DripStep: 0, Created: new Date() });
  });
  insertMany_('Contacts', fresh);
  markDonors_();
  const out = b.token ? apiFamily_(b) : {};
  out.added = fresh.length; out.skipped = skipped;
  return out;
}

function apiRemoveContact_(b) {
  const p = familyPlayer_(b.token);
  const c = find_('Contacts', 'ContactId', b.contactId);
  if (c && c.PlayerId === p.PlayerId) sheet_('Contacts').deleteRow(c._row);
  delete _cache.Contacts;
  return apiFamily_(b);
}

/* ---------- coach / booster (private link) ---------- */

function manageGroup_(token) {
  const g = token && find_('Groups', 'ManageToken', token);
  if (!g) throw new Error('This manager link is not valid. Ask the athletic director for a new one.');
  return g;
}

function apiManage_(b) {
  const g = manageGroup_(b.token), r = raisedMaps_(), site = siteUrl_();
  const contactCounts = {}, stats = { contacts: 0, emailed: 0, gave: 0, unsub: 0 };
  rows_('Contacts').forEach(c => {
    if (c.GroupId !== g.GroupId) return;
    contactCounts[c.PlayerId] = (contactCounts[c.PlayerId] || 0) + 1;
    stats.contacts++; if (Number(c.DripStep) || c.LastPushAt) stats.emailed++;
    if (truthy_(c.Donated)) stats.gave++; if (truthy_(c.Unsubscribed)) stats.unsub++;
  });
  const players = rows_('Players').filter(p => p.GroupId === g.GroupId && truthy_(p.Active))
    .sort((a, c) => String(a.LastName).localeCompare(c.LastName))
    .map(p => ({
      id: p.PlayerId, first: p.FirstName, last: p.LastName, jersey: p.Jersey, grade: p.Grade, parentEmail: p.ParentEmail,
      familyLink: site + '/#/family/' + p.FamilyToken, publicLink: site + '/?p=' + p.PlayerId,
      raised: r.byPlayer[p.PlayerId] || 0, goal: Number(p.Goal) || settingNum_('DEFAULT_PLAYER_GOAL', 500),
      contacts: contactCounts[p.PlayerId] || 0, consent: truthy_(p.Consent),
      photo: p.PhotoUrl || '', photoStatus: p.PhotoStatus || '', message: p.Message || '', messageStatus: p.MessageStatus || '',
      started: !!(p.Message || p.PhotoUrl || contactCounts[p.PlayerId])
    }));
  const names = {};
  players.forEach(p => { names[p.id] = p.first + ' ' + p.last; });
  const gifts = rows_('Donations').filter(d => d.GroupId === g.GroupId)
    .sort((a, c) => new Date(c.Created) - new Date(a.Created))
    .map(d => ({ name: d.DonorName || '', email: d.DonorEmail, amount: Number(d.Gift) || 0, fee: Number(d.FeeCovered) || 0,
                 player: names[d.PlayerId] || 'Team', anonymous: truthy_(d.Anonymous), note: d.Note || '',
                 when: iso_(d.Created), test: !truthy_(d.Livemode) }));
  return {
    config: config_(),
    group: Object.assign(publicGroup_(g, r.byGroup[g.GroupId]), {
      senderName: g.SenderName || '', replyTo: g.ReplyToEmail || '', connected: !!g.StripeAccountId,
      connectUrl: g.StripeAccountId ? '' : connectUrl_(g), publicLink: site + '/?g=' + g.Slug
    }),
    players: players, gifts: gifts, stats: stats,
    pushCooldownHours: settingNum_('PUSH_COOLDOWN_HOURS', 48),
    lastPush: Number(PropertiesService.getScriptProperties().getProperty('PUSH_' + g.GroupId) || 0)
  };
}

function apiManageSaveGroup_(b) {
  const g = manageGroup_(b.token), patch = {};
  if (b.blurb !== undefined) patch.Blurb = String(b.blurb).slice(0, 800);
  if (b.goal !== undefined && Number(b.goal) >= 0) patch.Goal = Math.round(Number(b.goal));
  if (b.senderName !== undefined) patch.SenderName = String(b.senderName).slice(0, 60);
  if (b.replyTo !== undefined) patch.ReplyToEmail = cleanEmail_(b.replyTo);
  update_('Groups', g._row, patch);
  return apiManage_(b);
}

function apiManageTeamPhoto_(b) {
  const g = manageGroup_(b.token);
  update_('Groups', g._row, { TeamPhotoUrl: savePhoto_(b.dataUrl, 'team-' + g.Slug + '-' + Date.now()) });
  return apiManage_(b);
}

function apiManageRoster_(b) {
  const g = manageGroup_(b.token);
  const have = {};
  rows_('Players').forEach(p => { if (p.GroupId === g.GroupId && truthy_(p.Active)) have[(p.FirstName + '|' + p.LastName).toLowerCase()] = 1; });
  const goal = settingNum_('DEFAULT_PLAYER_GOAL', 500), fresh = [];
  (b.rows || []).slice(0, 200).forEach(x => {
    const first = String(x.first || '').trim(), last = String(x.last || '').trim();
    if (!first || !last || have[(first + '|' + last).toLowerCase()]) return;
    have[(first + '|' + last).toLowerCase()] = 1;
    fresh.push({ PlayerId: newId_('p'), GroupId: g.GroupId, FirstName: first.slice(0, 40), LastName: last.slice(0, 40),
                 Jersey: String(x.jersey || '').slice(0, 4), Grade: String(x.grade || '').slice(0, 4),
                 ParentEmail: cleanEmail_(x.parentEmail), FamilyToken: newToken_(), PhotoStatus: '', MessageStatus: '',
                 Goal: goal, Consent: false, Active: true, Created: new Date() });
  });
  insertMany_('Players', fresh);
  const out = apiManage_(b);
  out.added = fresh.length;
  return out;
}

function apiManageApprove_(b) {
  const g = manageGroup_(b.token);
  const p = find_('Players', 'PlayerId', b.playerId);
  if (!p || p.GroupId !== g.GroupId) throw new Error('Player not found.');
  const status = b.approve ? 'approved' : 'rejected';
  update_('Players', p._row, b.field === 'photo' ? { PhotoStatus: status } : { MessageStatus: status });
  return apiManage_(b);
}

function apiManagePush_(b) {
  const g = manageGroup_(b.token);
  if (!g.StripeAccountId) throw new Error('Connect Stripe before sending emails.');
  const res = sendPush_(g);
  const out = apiManage_(b);
  out.result = res;
  return out;
}

function apiManageEmailFamilies_(b) {
  const g = manageGroup_(b.token);
  const out = apiManage_(b);
  out.sent = emailFamilies_(g, b.onlyUnfinished !== false);
  return out;
}

function apiManageRemovePlayer_(b) {
  const g = manageGroup_(b.token);
  const p = find_('Players', 'PlayerId', b.playerId);
  if (p && p.GroupId === g.GroupId) update_('Players', p._row, { Active: false });
  return apiManage_(b);
}

/* ---------- athletic director ---------- */

function adminCheck_(key) {
  const real = secret_('ADMIN_KEY');
  if (!real || key !== real) throw new Error('Not authorized.');
}

function apiAdmin_(b) {
  adminCheck_(b.key);
  const r = raisedMaps_(), site = siteUrl_(), pc = {}, cc = {}, gc = {};
  rows_('Players').forEach(p => { if (truthy_(p.Active)) pc[p.GroupId] = (pc[p.GroupId] || 0) + 1; });
  rows_('Contacts').forEach(c => { cc[c.GroupId] = (cc[c.GroupId] || 0) + 1; });
  rows_('Donations').forEach(d => { gc[d.GroupId] = (gc[d.GroupId] || 0) + 1; });
  const groups = rows_('Groups').map(g => ({
    id: g.GroupId, name: g.Name, type: g.Type, entity: g.EntityName, is501c3: truthy_(g.Is501c3), active: truthy_(g.Active),
    sort: g.SortOrder, connected: !!g.StripeAccountId, goal: Number(g.Goal) || 0, raised: r.byGroup[g.GroupId] || 0,
    gifts: gc[g.GroupId] || 0, players: pc[g.GroupId] || 0, contacts: cc[g.GroupId] || 0,
    manageLink: site + '/#/manage/' + g.ManageToken, publicLink: site + '/?g=' + g.Slug
  }));
  const gname = {}, pname = {};
  rows_('Groups').forEach(g => { gname[g.GroupId] = g.Name; });
  rows_('Players').forEach(p => { pname[p.PlayerId] = p.FirstName + ' ' + p.LastName; });
  const recent = rows_('Donations').slice().sort((a, c) => new Date(c.Created) - new Date(a.Created)).slice(0, 100)
    .map(d => ({ group: gname[d.GroupId] || '', player: pname[d.PlayerId] || '', name: d.DonorName, amount: Number(d.Gift) || 0,
                 fee: Number(d.FeeCovered) || 0, when: iso_(d.Created), test: !truthy_(d.Livemode) }));
  const tz = Session.getScriptTimeZone();
  return {
    config: config_(), groups: groups, recent: recent,
    emailsToday: Number(PropertiesService.getScriptProperties().getProperty('MAILCOUNT_' + Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd')) || 0),
    emailCap: settingNum_('DAILY_EMAIL_CAP', 280),
    stripeReady: !!(secret_('STRIPE_SECRET_KEY') && secret_('STRIPE_CLIENT_ID')),
    emailReady: !!(secret_('BREVO_API_KEY') && setting_('FROM_EMAIL', ''))
  };
}

function apiAdminAddGroup_(b) {
  adminCheck_(b.key);
  const name = String(b.name || '').trim();
  if (!name) throw new Error('Enter a group name.');
  let slug = slugify_(b.slug || name), n = 2;
  const base = slug;
  while (find_('Groups', 'Slug', slug)) slug = base + '-' + (n++);
  insert_('Groups', {
    GroupId: newId_('g'), Slug: slug, Name: name.slice(0, 60), Type: b.type || 'Sport',
    EntityName: String(b.entity || '').trim().slice(0, 80) || name + ' Booster Club',
    Is501c3: !!b.is501c3, Goal: Math.round(Number(b.goal) || 0), ManageToken: newToken_(),
    Active: true, SortOrder: Number(b.sort) || 50, Created: new Date()
  });
  return apiAdmin_(b);
}

function apiAdminUpdateGroup_(b) {
  adminCheck_(b.key);
  const g = find_('Groups', 'GroupId', b.groupId);
  if (!g) throw new Error('Group not found.');
  const patch = {};
  if (b.active !== undefined) patch.Active = !!b.active;
  if (b.sort !== undefined) patch.SortOrder = Number(b.sort) || 50;
  if (b.disconnect) patch.StripeAccountId = '';
  if (b.newManageLink) patch.ManageToken = newToken_();
  update_('Groups', g._row, patch);
  return apiAdmin_(b);
}

function apiAdminSync_(b) {
  adminCheck_(b.key);
  const n = syncDonations();
  const out = apiAdmin_(b);
  out.synced = n;
  return out;
}
