/* Back the Pack — demo data (used only when config.js has no API_URL, or ?demo=1).
 * Nothing here is real. Safe to delete once the site is live. */
(function () {
  const cfg = { org: 'Back the Pack', tagline: 'Hoschton Athletics · Fine Arts · Clubs', feePct: 0.029, feeFixed: 0.30, minGift: 10, maxGift: 10000, amounts: [25, 50, 100, 250] };
  const now = Date.now(), day = 86400000;
  const groups = [
    { slug: 'football', name: 'Football', type: 'Sport', entity: 'Hoschton Football Booster Club, Inc.', is501c3: true, goal: 25000, open: true, photo: '', blurb: 'Year one of Husky Football! Help us outfit the Pack with helmets, practice gear and team meals for Friday nights.' },
    { slug: 'volleyball', name: 'Volleyball', type: 'Sport', entity: 'Hoschton Volleyball Boosters', is501c3: true, goal: 8000, open: true, photo: '', blurb: '' },
    { slug: 'softball', name: 'Softball', type: 'Sport', entity: 'Hoschton Diamond Club', is501c3: false, goal: 10000, open: true, photo: '', blurb: '' },
    { slug: 'cross-country', name: 'Cross Country', type: 'Sport', entity: 'Hoschton XC Boosters', is501c3: true, goal: 4000, open: false, photo: '', blurb: '' },
    { slug: 'band', name: 'Marching Band', type: 'Fine Arts', entity: 'Hoschton Band Boosters, Inc.', is501c3: true, goal: 15000, open: true, photo: '', blurb: '' },
    { slug: 'theatre', name: 'Theatre', type: 'Fine Arts', entity: 'Hoschton Theatre Boosters', is501c3: true, goal: 5000, open: true, photo: '', blurb: '' }
  ];
  const names = [['Jordan', 'Smith', '12'], ['Mason', 'Reed', '7'], ['Eli', 'Turner', '22'], ['Cade', 'Wilson', '3'], ['Brooks', 'Hall', '55'], ['Tyce', 'Morgan', '18'], ['Grayson', 'Lee', '9'], ['Owen', 'Price', '41']];
  const players = names.map((n, i) => ({ id: 'p' + i, slug: 'football', first: n[0], last: n[1], name: n[0] + ' ' + n[1][0] + '.', jersey: n[2], photo: '', message: i === 0 ? 'Our first season as Huskies! I\'m raising money for new equipment and team meals. Thank you for backing the Pack!' : '', goal: 500, consent: i === 0, photoStatus: '', messageStatus: i === 0 ? 'approved' : '' }));
  const gifts = [
    ['football', 'p0', 'Grandma & Pop Smith', 250, 7.98, false, 'So proud of you!', 0.2],
    ['football', 'p0', 'Coach Davis', 50, 1.85, false, '', 1],
    ['football', 'p1', 'Anonymous', 100, 3.40, true, '', 1.5],
    ['football', 'p2', 'The Turner Family', 150, 4.95, false, 'Go Huskies!', 2],
    ['football', '', 'Hoschton Pizza Co.', 500, 0, false, '', 3],
    ['football', 'p0', 'Uncle Ray', 100, 3.40, false, '', 4],
    ['band', '', 'Mrs. Patel', 75, 2.63, false, '', 1],
    ['volleyball', '', 'Lisa M.', 40, 1.51, false, '', 2],
    ['softball', '', 'Diamond Dads', 300, 9.27, false, '', 3]
  ].map(g => ({ slug: g[0], pid: g[1], name: g[2], amount: g[3], fee: g[4], anonymous: g[5], note: g[6], when: new Date(now - g[7] * day).toISOString() }));
  const contacts = [
    { id: 'c1', name: 'Grandma Smith', email: 'grandma@example.com', phone: '(706) 555-0101', status: 'Gave' },
    { id: 'c2', name: 'Aunt Kim', email: 'kim@example.com', phone: '(706) 555-0144', status: 'Emailed 2x' },
    { id: 'c3', name: 'Coach Davis', email: 'davis@example.com', phone: '', status: 'Gave' }
  ];
  const raisedG = s => gifts.filter(x => x.slug === s).reduce((t, x) => t + x.amount, 0);
  const raisedP = id => gifts.filter(x => x.pid === id).reduce((t, x) => t + x.amount, 0);
  const pub = p => ({ id: p.id, name: p.name, first: p.first, jersey: p.jersey, photo: p.photo, message: p.message, goal: p.goal, raised: raisedP(p.id) });
  const grp = g => Object.assign({}, g, { raised: raisedG(g.slug) });
  const sup = list => list.map(x => ({ name: x.anonymous ? 'Anonymous' : x.name, forName: x.pid ? (players.find(p => p.id === x.pid) || {}).name : '', when: x.when }));
  const wait = v => new Promise(r => setTimeout(() => r(JSON.parse(JSON.stringify(v))), 250));
  const family = () => {
    const p = players[0];
    return { config: cfg, group: grp(groups[0]), player: Object.assign(pub(p), { firstName: p.first, lastName: p.last, rawMessage: p.message, messageStatus: p.messageStatus, rawPhoto: p.photo, photoStatus: p.photoStatus, consent: p.consent, consentName: 'Pat Smith' }),
             gifts: gifts.filter(x => x.pid === p.id).map(x => ({ name: x.name, amount: x.amount, note: x.note, when: x.when })), contacts: contacts, requireApproval: true };
  };
  const manage = () => ({
    config: cfg,
    group: Object.assign(grp(groups[0]), { senderName: '', replyTo: 'hoschtonfootballboosters@gmail.com', connected: true, connectUrl: '', publicLink: location.pathname + '?g=football&demo=1' }),
    players: players.map((p, i) => ({ id: p.id, first: p.first, last: p.last, jersey: p.jersey, grade: '10', parentEmail: p.first.toLowerCase() + '.parent@example.com', familyLink: location.pathname + '?demo=1#/family/demo', publicLink: '?p=' + p.id, raised: raisedP(p.id), goal: p.goal, contacts: i === 0 ? 3 : (i % 3), consent: p.consent, photo: i === 1 ? 'assets/husky.png' : '', photoStatus: i === 1 ? 'pending' : '', message: i === 2 ? 'Help me get our team to camp this summer!' : p.message, messageStatus: i === 2 ? 'pending' : p.messageStatus, started: i < 4 })),
    gifts: gifts.filter(x => x.slug === 'football').map(x => ({ name: x.name, email: 'donor@example.com', amount: x.amount, fee: x.fee, player: x.pid ? players.find(p => p.id === x.pid).first + ' ' + players.find(p => p.id === x.pid).last : 'Team', anonymous: x.anonymous, note: x.note, when: x.when, test: true })),
    stats: { contacts: 46, emailed: 31, gave: 6, unsub: 1 }, pushCooldownHours: 48, lastPush: 0
  });
  const admin = () => ({
    config: cfg, emailsToday: 37, emailCap: 280, stripeReady: true, emailReady: true,
    groups: groups.map((g, i) => ({ id: 'g' + i, name: g.name, type: g.type, entity: g.entity, is501c3: g.is501c3, active: true, connected: g.open, goal: g.goal, raised: raisedG(g.slug), gifts: gifts.filter(x => x.slug === g.slug).length, players: g.slug === 'football' ? 8 : 0, contacts: g.slug === 'football' ? 46 : 0, manageLink: location.pathname + '?demo=1#/manage/demo', publicLink: '?g=' + g.slug })),
    recent: gifts.map(x => ({ group: groups.find(g => g.slug === x.slug).name, player: x.pid ? players.find(p => p.id === x.pid).first : '', name: x.name, amount: x.amount, fee: x.fee, when: x.when, test: true }))
  });

  window.BTP_DEMO = function (action, b) {
    switch (action) {
      case 'home': return wait({ config: cfg, groups: groups.map(g => Object.assign(grp(g), { players: g.slug === 'football' ? players.length : 0 })), total: gifts.reduce((t, x) => t + x.amount, 0), gifts: gifts.length });
      case 'group': { const g = groups.find(x => x.slug === b.slug); if (!g) return Promise.reject(new Error('That page was not found.'));
        return wait({ config: cfg, group: grp(g), players: players.filter(p => p.slug === g.slug).map(pub), supporters: sup(gifts.filter(x => x.slug === g.slug)) }); }
      case 'player': { const p = players.find(x => x.id === b.id); if (!p) return Promise.reject(new Error('That page was not found.'));
        return wait({ config: cfg, group: grp(groups[0]), player: pub(p), supporters: sup(gifts.filter(x => x.pid === p.id)) }); }
      case 'checkout': return Promise.reject(new Error('Demo mode — checkout opens Stripe once the site is connected.'));
      case 'family': return wait(family());
      case 'familySave': if (b.message !== undefined) { players[0].message = b.message; players[0].messageStatus = 'pending'; } if (b.goal) players[0].goal = Number(b.goal); return wait(family());
      case 'familyPhoto': players[0].photo = b.dataUrl; players[0].photoStatus = 'pending'; return wait(family());
      case 'addContacts': (b.contacts || []).forEach((c, i) => contacts.push({ id: 'n' + Date.now() + i, name: c.name, email: c.email, phone: c.phone, status: c.email ? 'Queued' : 'Text only' })); return wait(Object.assign(family(), { added: (b.contacts || []).length, skipped: 0 }));
      case 'removeContact': { const i = contacts.findIndex(c => c.id === b.contactId); if (i >= 0) contacts.splice(i, 1); return wait(family()); }
      case 'manage': case 'manageSaveGroup': case 'manageApprove': case 'manageRemovePlayer': case 'manageTeamPhoto': return wait(manage());
      case 'manageRoster': return wait(Object.assign(manage(), { added: (b.rows || []).length }));
      case 'manageEmailFamilies': return wait(Object.assign(manage(), { sent: 4 }));
      case 'managePush': return wait(Object.assign(manage(), { result: { sent: 31, skipped: 15 } }));
      case 'admin': case 'adminUpdateGroup': case 'adminAddGroup': return wait(admin());
      case 'adminSync': return wait(Object.assign(admin(), { synced: 0 }));
      default: return Promise.reject(new Error('Unknown request'));
    }
  };
})();
