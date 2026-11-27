/**
 * Hoschton Giving — Config.gs
 * Sheet layouts, default settings, and default email templates.
 * Secrets (Stripe keys, Brevo key, admin key) live in Script Properties, never in the sheet.
 */

const SCHEMA = {
  Groups: ['GroupId', 'Slug', 'Name', 'Type', 'EntityName', 'Is501c3', 'Goal', 'TeamPhotoUrl', 'Blurb',
           'SenderName', 'ReplyToEmail', 'StripeAccountId', 'ManageToken', 'Active', 'SortOrder', 'Created'],
  Players: ['PlayerId', 'GroupId', 'FirstName', 'LastName', 'Jersey', 'Grade', 'ParentEmail', 'FamilyToken',
            'PhotoUrl', 'PhotoStatus', 'Message', 'MessageStatus', 'Goal', 'Consent', 'ConsentName', 'ConsentAt',
            'Active', 'Created'],
  Contacts: ['ContactId', 'PlayerId', 'GroupId', 'Name', 'Email', 'Phone', 'AddedBy', 'Unsubscribed', 'Donated',
             'DripStep', 'LastSentAt', 'LastPushAt', 'Created'],
  Donations: ['SessionId', 'GroupId', 'PlayerId', 'DonorName', 'DonorEmail', 'Gift', 'FeeCovered', 'Total',
              'Anonymous', 'Note', 'Created', 'Livemode'],
  Templates: ['Step', 'Subject', 'Body'],
  EmailLog: ['Time', 'To', 'Kind', 'GroupId', 'PlayerId', 'Status', 'Detail'],
  Settings: ['Key', 'Value', 'Notes']
};

// Columns that must stay plain text (so phone numbers / jerseys like "07" aren't mangled)
const TEXT_COLUMNS = { Players: ['Jersey', 'Grade'], Contacts: ['Phone'] };

const DEFAULT_SETTINGS = [
  ['ORG_NAME', 'Back the Pack', 'Campaign name shown in the site header and emails'],
  ['TAGLINE', 'Hoschton Athletics · Fine Arts · Clubs', 'Shown under the header'],
  ['SITE_URL', 'https://YOUR-SITE.pages.dev', 'Public site address, no trailing slash'],
  ['FROM_EMAIL', '', 'Verified sender address in Brevo (e.g. give@yourdomain.com). Blank = send from this Google account'],
  ['MAILING_ADDRESS', 'Hoschton High School Athletics · Hoschton, GA', 'Postal address printed in every email footer (required by law)'],
  ['FEE_PERCENT', '0.029', 'Card processing percent used for "cover the fee" (0.029 = 2.9%; 0.022 if nonprofit rate)'],
  ['FEE_FIXED', '0.30', 'Card processing fixed fee in dollars'],
  ['MIN_GIFT', '10', 'Smallest gift allowed (also blocks card-testing)'],
  ['MAX_GIFT', '10000', 'Largest single online gift'],
  ['SUGGESTED_AMOUNTS', '25,50,100,250', 'Amount buttons on the give screen'],
  ['DEFAULT_PLAYER_GOAL', '500', 'Starting goal for each player page'],
  ['DRIP_DAYS', '0,5,12,21', 'Days after a contact is added to send email 1, 2, 3, 4'],
  ['SEND_HOUR_START', '8', 'Earliest hour (24h, school time zone) automatic emails go out'],
  ['SEND_HOUR_END', '20', 'Automatic emails stop at this hour'],
  ['DAILY_EMAIL_CAP', '280', 'Max emails per day — set to your email plan limit'],
  ['PUSH_COOLDOWN_HOURS', '48', 'How often a coach/booster can push an email round'],
  ['REQUIRE_APPROVAL', 'TRUE', 'Photos and messages wait for coach/booster approval before showing'],
  ['SHOW_LAST_NAME', 'FALSE', 'FALSE shows "Jordan S." instead of full last names']
];

const DEFAULT_TEMPLATES = [
  ['1', '{{playerFirst}} is raising money for {{groupName}}',
   'Hi {{contactFirst}},\n\n{{playerFirst}} is a member of {{groupName}} at Hoschton High School, and the team is raising money for the season ahead. {{playerFirst}} asked us to reach out to you personally.\n\nEvery gift made through {{playerFirst}}\'s page goes directly to {{entityName}} and is credited to {{playerFirst}}.\n\nThank you for supporting the Pack!'],
  ['2', 'Can you help {{playerFirst}} reach the goal?',
   'Hi {{contactFirst}},\n\n{{playerFirst}} has raised {{raised}} toward a goal of {{goal}} for {{groupName}}. A gift of any size helps cover equipment, travel and the costs that keep the program running.\n\nIt only takes a minute, and you can cover the card fee so the team keeps 100%.'],
  ['3', '{{playerFirst}} is {{percent}} of the way there',
   'Hi {{contactFirst}},\n\nQuick update: {{playerFirst}} is {{percent}} of the way to the {{goal}} goal for {{groupName}}.\n\nIf you have been meaning to give, now is a great time. Thank you for being part of {{playerFirst}}\'s Pack.'],
  ['4', 'Last call for {{groupName}}',
   'Hi {{contactFirst}},\n\nThis is the last reminder from {{playerFirst}}\'s fundraising page for {{groupName}}. We won\'t keep filling your inbox — but if you would like to help, the link below is still open.\n\nThank you!'],
  ['PUSH', 'An update from {{groupName}}',
   'Hi {{contactFirst}},\n\n{{groupName}} is pushing toward its fundraising goal and {{playerFirst}} would love your support. {{playerFirst}} has raised {{raised}} so far.\n\nThank you for supporting Hoschton Athletics!'],
  ['FAMILY_INVITE', 'Finish {{playerFirst}}\'s giving page',
   'Hi,\n\n{{groupName}} has set up a giving page for {{playerFirst}}. It takes about five minutes to finish: add a photo, a short message, and the email addresses of family and friends who might want to support the team.\n\nThis link is private to your family — please don\'t post it publicly.']
];

/** Read one setting from the Settings sheet (cached per execution). */
let _settings = null;
function setting_(key, dflt) {
  if (!_settings) {
    _settings = {};
    rows_('Settings').forEach(r => { _settings[String(r.Key).trim()] = r.Value; });
  }
  const v = _settings[key];
  return (v === undefined || v === '') ? dflt : v;
}
function settingNum_(key, dflt) { const n = Number(setting_(key, dflt)); return isNaN(n) ? dflt : n; }
function settingBool_(key, dflt) {
  const v = setting_(key, dflt);
  return v === true || String(v).toUpperCase() === 'TRUE';
}
function secret_(key) { return PropertiesService.getScriptProperties().getProperty(key) || ''; }
function siteUrl_() { return String(setting_('SITE_URL', '')).replace(/\/+$/, ''); }
