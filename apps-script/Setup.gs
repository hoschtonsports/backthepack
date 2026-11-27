/**
 * Hoschton Giving — Setup.gs
 * Run setup() once from the Apps Script editor. Safe to run again (it only adds what's missing).
 */

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const props = PropertiesService.getScriptProperties();
  props.setProperty('SHEET_ID', ss.getId());

  Object.keys(SCHEMA).forEach(name => {
    let s = ss.getSheetByName(name);
    if (!s) s = ss.insertSheet(name);
    const h = SCHEMA[name];
    s.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold')
      .setBackground('#13284A').setFontColor('#FFFFFF');
    s.setFrozenRows(1);
    (TEXT_COLUMNS[name] || []).forEach(col => {
      const c = h.indexOf(col) + 1;
      s.getRange(2, c, Math.max(s.getMaxRows() - 1, 1), 1).setNumberFormat('@');
    });
  });

  const settings = ss.getSheetByName('Settings');
  if (settings.getLastRow() < 2) {
    settings.getRange(2, 1, DEFAULT_SETTINGS.length, 3).setValues(DEFAULT_SETTINGS);
  } else {
    const have = settings.getRange(2, 1, settings.getLastRow() - 1, 1).getValues().map(r => String(r[0]));
    DEFAULT_SETTINGS.filter(r => have.indexOf(r[0]) < 0).forEach(r => settings.appendRow(r));
  }
  settings.autoResizeColumns(1, 3);

  const tpl = ss.getSheetByName('Templates');
  if (tpl.getLastRow() < 2) tpl.getRange(2, 1, DEFAULT_TEMPLATES.length, 3).setValues(DEFAULT_TEMPLATES);
  tpl.setColumnWidth(3, 600);

  const sheet1 = ss.getSheetByName('Sheet1');
  if (sheet1 && sheet1.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(sheet1);

  if (!props.getProperty('ADMIN_KEY')) props.setProperty('ADMIN_KEY', newToken_());
  if (!props.getProperty('SIGNING_SECRET')) props.setProperty('SIGNING_SECRET', newToken_());
  photoFolder_();

  // Triggers: pull donations every 15 minutes, send drip emails hourly
  ScriptApp.getProjectTriggers().forEach(t => {
    if (['syncDonations', 'processDrip'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('syncDonations').timeBased().everyMinutes(15).create();
  ScriptApp.newTrigger('processDrip').timeBased().everyHours(1).create();

  showSetupInfo();
}

/** Logs the links you need. Run any time (View → Logs / Execution log). */
function showSetupInfo() {
  const props = PropertiesService.getScriptProperties();
  const url = ScriptApp.getService().getUrl();
  Logger.log('Web app URL (paste into site/config.js and Stripe redirect URI): ' + (url || 'Deploy first: Deploy → New deployment → Web app'));
  Logger.log('AD dashboard: ' + siteUrl_() + '/#/ad/' + props.getProperty('ADMIN_KEY'));
  ['STRIPE_SECRET_KEY', 'STRIPE_CLIENT_ID', 'BREVO_API_KEY'].forEach(k => {
    Logger.log(k + ': ' + (props.getProperty(k) ? 'set' : 'NOT SET (Project Settings → Script Properties)'));
  });
}

/** Creates a brand-new AD key (old dashboard link stops working). */
function rotateAdminKey() {
  PropertiesService.getScriptProperties().setProperty('ADMIN_KEY', newToken_());
  showSetupInfo();
}
