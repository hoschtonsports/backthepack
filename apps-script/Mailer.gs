/**
 * Hoschton Giving — Mailer.gs
 * Sends branded emails through Brevo (if BREVO_API_KEY + FROM_EMAIL are set) or this Google account.
 * Drip: contacts get email 1..4 on the DRIP_DAYS schedule and stop the moment they give or unsubscribe.
 */

function sendEmail_(o) {
  const tz = Session.getScriptTimeZone();
  const day = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  const props = PropertiesService.getScriptProperties();
  const count = Number(props.getProperty('MAILCOUNT_' + day) || 0);
  if (count >= settingNum_('DAILY_EMAIL_CAP', 280)) throw new Error('Daily email limit reached — the rest will go out tomorrow.');

  const brevo = secret_('BREVO_API_KEY');
  const from = String(setting_('FROM_EMAIL', '')).trim();
  if (brevo && from) {
    const payload = {
      sender: { name: o.senderName || setting_('ORG_NAME', 'Back the Pack'), email: from },
      to: [{ email: o.to, name: o.toName || undefined }],
      subject: o.subject, htmlContent: o.html
    };
    if (o.replyTo) payload.replyTo = { email: o.replyTo };
    if (o.unsubUrl) payload.headers = { 'List-Unsubscribe': '<' + o.unsubUrl + '>' };
    const res = UrlFetchApp.fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { 'api-key': brevo, accept: 'application/json' }, payload: JSON.stringify(payload)
    });
    if (res.getResponseCode() >= 300) throw new Error('Email service: ' + res.getContentText().slice(0, 200));
  } else {
    const opt = { to: o.to, subject: o.subject, htmlBody: o.html, name: o.senderName || setting_('ORG_NAME', 'Back the Pack') };
    if (o.replyTo) opt.replyTo = o.replyTo;
    MailApp.sendEmail(opt);
  }
  props.setProperty('MAILCOUNT_' + day, String(count + 1));
  logEmail_(o.to, o.kind, o.groupId, o.playerId, 'sent', o.subject);
}

function logEmail_(to, kind, groupId, playerId, status, detail) {
  try { insert_('EmailLog', { Time: new Date(), To: to, Kind: kind, GroupId: groupId, PlayerId: playerId, Status: status, Detail: detail }); }
  catch (e) { /* logging must never break sending */ }
}

function esc_(s) {
  return String(s === undefined || s === null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function render_(tpl, vars) {
  return String(tpl || '').replace(/\{\{(\w+)\}\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : ''));
}

/** Branded HTML email: navy header, husky, paragraphs, big button, legal footer. */
function emailHtml_(o) {
  const site = siteUrl_();
  const paras = esc_(o.body).split(/\n\s*\n/).map(p =>
    '<p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:#1d2b45">' + p.replace(/\n/g, '<br>') + '</p>').join('');
  const photo = o.photo ? '<img src="' + esc_(o.photo) + '" width="120" height="120" alt="" style="display:block;margin:0 auto 18px;width:120px;height:120px;border-radius:60px;object-fit:cover;border:4px solid #7BADD5">' : '';
  return '<!DOCTYPE html><html><body style="margin:0;background:#EEF3F9;font-family:Arial,Helvetica,sans-serif">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF3F9;padding:24px 12px"><tr><td align="center">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden">' +
    '<tr><td style="background:#13284A;padding:22px 24px;text-align:center">' +
    '<img src="' + site + '/assets/husky-dark.png" width="56" alt="Hoschton Huskies" style="display:block;margin:0 auto 8px;width:56px">' +
    '<div style="color:#ffffff;font-size:22px;font-weight:bold;letter-spacing:2px;text-transform:uppercase">' + esc_(setting_('ORG_NAME', 'Back the Pack')) + '</div>' +
    '<div style="color:#7BADD5;font-size:13px;letter-spacing:1px;margin-top:4px">' + esc_(o.groupName || '') + '</div></td></tr>' +
    '<tr><td style="padding:28px 28px 8px">' + photo + paras + '</td></tr>' +
    (o.link ? '<tr><td align="center" style="padding:4px 28px 28px"><a href="' + esc_(o.link) + '" style="display:inline-block;background:#7BADD5;color:#13284A;font-weight:bold;font-size:17px;text-decoration:none;padding:15px 30px;border-radius:999px">' + esc_(o.button || 'Give now') + '</a></td></tr>' : '') +
    '<tr><td style="background:#F4F7FB;padding:18px 24px;font-size:12px;line-height:1.5;color:#5b6b85;text-align:center">' +
    'Gifts go directly to ' + esc_(o.entityName || 'the booster club') + ', not to Jackson County Schools.<br>' +
    esc_(setting_('MAILING_ADDRESS', '')) +
    (o.unsubUrl ? '<br><a href="' + esc_(o.unsubUrl) + '" style="color:#5b6b85">Unsubscribe</a>' : '') +
    '</td></tr></table></td></tr></table></body></html>';
}

function templates_() {
  const t = {};
  rows_('Templates').forEach(r => { t[String(r.Step).trim()] = r; });
  return t;
}

function unsubUrl_(contactId) {
  return ScriptApp.getService().getUrl() + '?action=unsub&c=' + encodeURIComponent(contactId) + '&s=' + sign_(contactId);
}

function sign_(s) {
  const raw = Utilities.computeHmacSha256Signature(String(s), secret_('SIGNING_SECRET') || 'x');
  return Utilities.base64EncodeWebSafe(raw).replace(/=+$/, '').slice(0, 22);
}

function unsubscribe_(p) {
  if (!p.c || sign_(p.c) !== p.s) return htmlMsg_('This unsubscribe link is not valid.');
  const c = find_('Contacts', 'ContactId', p.c);
  if (!c) return htmlMsg_('You are unsubscribed.');
  const email = String(c.Email).toLowerCase();
  rows_('Contacts').forEach(r => {
    if (String(r.Email).toLowerCase() === email && !truthy_(r.Unsubscribed)) update_('Contacts', r._row, { Unsubscribed: true });
  });
  return htmlMsg_('You are unsubscribed and won\'t receive more Back the Pack emails. Thank you for supporting Hoschton!');
}

function contactVars_(c, p, g, raisedByPlayer) {
  const raised = raisedByPlayer[p.PlayerId] || 0;
  const goal = Number(p.Goal) || settingNum_('DEFAULT_PLAYER_GOAL', 500);
  return {
    contactFirst: String(c.Name || '').trim().split(/\s+/)[0] || 'there',
    playerFirst: p.FirstName, playerName: displayName_(p),
    groupName: g.Name, entityName: g.EntityName || g.Name,
    raised: money_(raised), goal: money_(goal),
    percent: Math.min(100, Math.round(raised / goal * 100)) + '%'
  };
}

function sendContactEmail_(c, p, g, tpl, kind, raisedByPlayer) {
  const v = contactVars_(c, p, g, raisedByPlayer);
  const unsub = unsubUrl_(c.ContactId);
  sendEmail_({
    to: c.Email, toName: c.Name, kind: kind, groupId: g.GroupId, playerId: p.PlayerId,
    subject: render_(tpl.Subject, v),
    senderName: g.SenderName || (p.FirstName + ' via ' + g.Name),
    replyTo: g.ReplyToEmail || '', unsubUrl: unsub,
    html: emailHtml_({
      body: render_(tpl.Body, v), groupName: g.Name, entityName: v.entityName, unsubUrl: unsub,
      photo: publicPhoto_(p), link: siteUrl_() + '/?p=' + p.PlayerId, button: 'Give in honor of ' + p.FirstName
    })
  });
}

function raisedMaps_() {
  const byPlayer = {}, byGroup = {};
  rows_('Donations').forEach(d => {
    const amt = Number(d.Gift) || 0;
    byGroup[d.GroupId] = (byGroup[d.GroupId] || 0) + amt;
    if (d.PlayerId) byPlayer[d.PlayerId] = (byPlayer[d.PlayerId] || 0) + amt;
  });
  return { byPlayer: byPlayer, byGroup: byGroup };
}

function eligible_(c, g, p) {
  return c.Email && !truthy_(c.Unsubscribed) && !truthy_(c.Donated) &&
         g && truthy_(g.Active) && g.StripeAccountId && p && truthy_(p.Active);
}

/** Hourly trigger: sends whichever drip email is due for each contact. */
function processDrip() {
  syncDonations_safe_(); // first, so anyone who just gave is skipped
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;
  try {
    const tz = Session.getScriptTimeZone();
    const hour = Number(Utilities.formatDate(new Date(), tz, 'H'));
    if (hour < settingNum_('SEND_HOUR_START', 8) || hour >= settingNum_('SEND_HOUR_END', 20)) return;
    const days = String(setting_('DRIP_DAYS', '0,5,12,21')).split(',').map(Number).filter(n => !isNaN(n));
    const tpl = templates_(), groups = {}, players = {};
    rows_('Groups').forEach(g => { groups[g.GroupId] = g; });
    rows_('Players').forEach(p => { players[p.PlayerId] = p; });
    const raised = raisedMaps_().byPlayer, start = Date.now(), now = new Date();
    for (const c of rows_('Contacts')) {
      if (Date.now() - start > 4.5 * 60 * 1000) break;
      const g = groups[c.GroupId], p = players[c.PlayerId];
      if (!eligible_(c, g, p)) continue;
      const step = Number(c.DripStep) || 0;
      if (step >= days.length || !tpl[String(step + 1)]) continue;
      const base = step === 0 ? new Date(c.Created) : new Date(c.LastSentAt);
      const wait = step === 0 ? days[0] : days[step] - days[step - 1];
      if (now - base < wait * 86400000) continue;
      if (c.LastPushAt && now - new Date(c.LastPushAt) < 2 * 86400000) continue;
      try {
        sendContactEmail_(c, p, g, tpl[String(step + 1)], 'drip' + (step + 1), raised);
        update_('Contacts', c._row, { DripStep: step + 1, LastSentAt: now });
      } catch (err) {
        logEmail_(c.Email, 'drip' + (step + 1), c.GroupId, c.PlayerId, 'error', err.message);
        if (/limit/i.test(err.message)) break;
      }
    }
  } finally {
    lock.releaseLock();
  }
}

function syncDonations_safe_() {
  try { syncDonations(); } catch (e) { logEmail_('', 'sync-error', '', '', 'error', e.message); }
}

/** Coach/booster "push" button: one email to every eligible contact in the group. */
function sendPush_(g) {
  const props = PropertiesService.getScriptProperties();
  const last = Number(props.getProperty('PUSH_' + g.GroupId) || 0);
  const cooldown = settingNum_('PUSH_COOLDOWN_HOURS', 48);
  if (Date.now() - last < cooldown * 3600000) {
    const hrs = Math.ceil((cooldown * 3600000 - (Date.now() - last)) / 3600000);
    throw new Error('An email round already went out recently. You can send another in about ' + hrs + ' hours.');
  }
  syncDonations_safe_();
  const tpl = templates_()['PUSH'];
  if (!tpl) throw new Error('Missing PUSH template in the Templates tab');
  const players = {};
  rows_('Players').forEach(p => { players[p.PlayerId] = p; });
  const raised = raisedMaps_().byPlayer, now = new Date();
  let sent = 0, skipped = 0;
  for (const c of rows_('Contacts')) {
    if (c.GroupId !== g.GroupId) continue;
    const p = players[c.PlayerId];
    if (!eligible_(c, g, p) || (c.LastSentAt && now - new Date(c.LastSentAt) < 86400000)) { skipped++; continue; }
    try { sendContactEmail_(c, p, g, tpl, 'push', raised); update_('Contacts', c._row, { LastPushAt: now }); sent++; }
    catch (err) { if (/limit/i.test(err.message)) break; skipped++; }
  }
  props.setProperty('PUSH_' + g.GroupId, String(Date.now()));
  return { sent: sent, skipped: skipped };
}

/** Emails each parent the private "finish your page" link. */
function emailFamilies_(g, onlyUnfinished) {
  const tpl = templates_()['FAMILY_INVITE'];
  let sent = 0;
  rows_('Players').forEach(p => {
    if (p.GroupId !== g.GroupId || !truthy_(p.Active) || !cleanEmail_(p.ParentEmail)) return;
    if (onlyUnfinished && (p.Message || p.PhotoUrl)) return;
    const v = { playerFirst: p.FirstName, groupName: g.Name, entityName: g.EntityName || g.Name };
    try {
      sendEmail_({
        to: cleanEmail_(p.ParentEmail), kind: 'family-invite', groupId: g.GroupId, playerId: p.PlayerId,
        subject: render_(tpl.Subject, v), senderName: g.SenderName || g.Name, replyTo: g.ReplyToEmail || '',
        html: emailHtml_({ body: render_(tpl.Body, v), groupName: g.Name, entityName: v.entityName,
                           link: siteUrl_() + '/#/family/' + p.FamilyToken, button: 'Finish ' + p.FirstName + '\'s page' })
      });
      sent++;
    } catch (err) { if (/limit/i.test(err.message)) throw err; }
  });
  return sent;
}
