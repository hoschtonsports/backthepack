/**
 * Hoschton Giving — Stripe.gs
 * Stripe Connect (Standard accounts): each booster club connects its own Stripe account.
 * Money goes straight to the club. This code only creates checkout pages and reads completed gifts.
 */

function stripeReq_(method, path, params, account) {
  const key = secret_('STRIPE_SECRET_KEY');
  if (!key) throw new Error('Stripe is not set up yet (STRIPE_SECRET_KEY missing)');
  const opt = { method: method, headers: { Authorization: 'Bearer ' + key }, muteHttpExceptions: true };
  if (account) opt.headers['Stripe-Account'] = account;
  let url = 'https://api.stripe.com' + path;
  if (params) {
    const q = formEncode_(params);
    if (method === 'get') url += '?' + q;
    else { opt.payload = q; opt.contentType = 'application/x-www-form-urlencoded'; }
  }
  const res = UrlFetchApp.fetch(url, opt);
  const j = JSON.parse(res.getContentText());
  if (res.getResponseCode() >= 300) throw new Error((j.error && j.error.message) || 'Stripe error');
  return j;
}

function formEncode_(obj, prefix) {
  const parts = [];
  Object.keys(obj).forEach(k => {
    const v = obj[k];
    if (v === undefined || v === null || v === '') return;
    const key = prefix ? prefix + '[' + k + ']' : k;
    if (typeof v === 'object') parts.push(formEncode_(v, key));
    else parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(v));
  });
  return parts.filter(Boolean).join('&');
}

/** Exact amount to add so the club nets the full gift after card fees. */
function feeFor_(gift) {
  const pct = settingNum_('FEE_PERCENT', 0.029), fixed = settingNum_('FEE_FIXED', 0.30);
  return Math.round(((gift + fixed) / (1 - pct) - gift) * 100) / 100;
}

/** "Connect with Stripe" link for a group (state = its manage token). */
function connectUrl_(group) {
  const clientId = secret_('STRIPE_CLIENT_ID');
  const redirect = ScriptApp.getService().getUrl();
  if (!clientId || !redirect) return '';
  return 'https://connect.stripe.com/oauth/authorize?response_type=code&scope=read_write' +
    '&client_id=' + encodeURIComponent(clientId) +
    '&state=' + encodeURIComponent(group.ManageToken) +
    '&redirect_uri=' + encodeURIComponent(redirect) +
    '&stripe_user[business_type]=non_profit' +
    '&stripe_user[business_name]=' + encodeURIComponent(group.EntityName || group.Name);
}

/** Stripe sends the treasurer back here after they authorize. */
function oauthCallback_(p) {
  const g = find_('Groups', 'ManageToken', p.state);
  if (!g) return htmlMsg_('This connection link is not valid. Ask the athletic director for a new one.');
  const key = secret_('STRIPE_SECRET_KEY');
  const res = UrlFetchApp.fetch('https://connect.stripe.com/oauth/token', {
    method: 'post', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + key },
    payload: { grant_type: 'authorization_code', code: p.code }
  });
  const j = JSON.parse(res.getContentText());
  if (!j.stripe_user_id) return htmlMsg_('Stripe could not finish connecting: ' + (j.error_description || 'unknown error'),
                                        siteUrl_() + '/#/manage/' + g.ManageToken);
  update_('Groups', g._row, { StripeAccountId: j.stripe_user_id });
  return htmlMsg_('✅ ' + (g.EntityName || g.Name) + ' is connected to Stripe. Gifts will deposit directly into your bank account.',
                  siteUrl_() + '/#/manage/' + g.ManageToken);
}

/** Creates a Stripe Checkout page on the club's own account. */
function createCheckout_(g, player, gift, coverFee, opts) {
  if (!g.StripeAccountId) throw new Error(g.Name + ' is not accepting online gifts yet.');
  const fee = coverFee ? feeFor_(gift) : 0;
  const forName = player ? displayName_(player) : '';
  const desc = 'Gift to ' + (g.EntityName || g.Name) + (player ? ' in honor of ' + forName : '');
  const meta = {
    hhs_group: g.GroupId, hhs_player: player ? player.PlayerId : '',
    gift: gift.toFixed(2), fee: fee.toFixed(2),
    anonymous: opts.anonymous ? 'yes' : 'no',
    display_name: String(opts.displayName || '').slice(0, 60),
    note: String(opts.note || '').slice(0, 200)
  };
  const items = [{ quantity: 1, price_data: { currency: 'usd', unit_amount: Math.round(gift * 100),
                   product_data: { name: desc } } }];
  if (fee > 0) items.push({ quantity: 1, price_data: { currency: 'usd', unit_amount: Math.round(fee * 100),
                   product_data: { name: 'Card processing fee (covered by you — thank you!)' } } });
  const back = siteUrl_() + (player ? '/?p=' + player.PlayerId : '/?g=' + g.Slug);
  const session = stripeReq_('post', '/v1/checkout/sessions', {
    mode: 'payment', submit_type: 'donate', line_items: items, metadata: meta,
    payment_intent_data: { description: desc, metadata: meta },
    success_url: siteUrl_() + '/?thanks=' + g.Slug + (player ? '&p=' + player.PlayerId : ''),
    cancel_url: back
  }, g.StripeAccountId);
  return session.url;
}

/** Pulls completed gifts from every connected club into the Donations tab. Runs every 15 minutes. */
function syncDonations() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return 0;
  try {
    if (!secret_('STRIPE_SECRET_KEY')) return 0;
    const props = PropertiesService.getScriptProperties();
    const seen = {};
    rows_('Donations').forEach(d => { seen[d.SessionId] = true; });
    const accounts = {};
    rows_('Groups').forEach(g => { if (g.StripeAccountId) accounts[g.StripeAccountId] = true; });
    const fresh = [];
    Object.keys(accounts).forEach(acct => {
      const since = Number(props.getProperty('SYNC_' + acct) || 0);
      const started = Math.floor(Date.now() / 1000);
      let after = null, more = true, guard = 0;
      while (more && guard++ < 20) {
        const params = { limit: 100, created: { gte: Math.max(since - 3600, 0) } };
        if (after) params.starting_after = after;
        let page;
        try { page = stripeReq_('get', '/v1/checkout/sessions', params, acct); }
        catch (err) { logEmail_('', 'sync-error', '', '', 'error', acct + ': ' + err.message); break; }
        page.data.forEach(s => {
          after = s.id;
          const m = s.metadata || {};
          if (!m.hhs_group || seen[s.id] || s.status !== 'complete' || s.payment_status !== 'paid') return;
          seen[s.id] = true;
          const cd = s.customer_details || {};
          fresh.push({
            SessionId: s.id, GroupId: m.hhs_group, PlayerId: m.hhs_player || '',
            DonorName: m.display_name || cd.name || '', DonorEmail: String(cd.email || '').toLowerCase(),
            Gift: Number(m.gift) || (s.amount_total / 100), FeeCovered: Number(m.fee) || 0,
            Total: s.amount_total / 100, Anonymous: m.anonymous === 'yes', Note: m.note || '',
            Created: new Date(s.created * 1000), Livemode: !!s.livemode
          });
        });
        more = page.has_more;
      }
      props.setProperty('SYNC_' + acct, String(started));
    });
    insertMany_('Donations', fresh);
    markDonors_();
    return fresh.length;
  } finally {
    lock.releaseLock();
  }
}

/** Stops drip emails to anyone who has already given to that group. */
function markDonors_() {
  const given = {};
  rows_('Donations').forEach(d => { if (d.DonorEmail) given[d.GroupId + '|' + String(d.DonorEmail).toLowerCase()] = true; });
  rows_('Contacts').forEach(c => {
    if (!truthy_(c.Donated) && c.Email && given[c.GroupId + '|' + String(c.Email).toLowerCase()]) {
      update_('Contacts', c._row, { Donated: true });
    }
  });
}
