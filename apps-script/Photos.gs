/**
 * Hoschton Giving — Photos.gs
 * Saves uploaded photos to a Drive folder and returns a public image link.
 * The site shrinks photos before upload, so files are small.
 */

function photoFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('PHOTO_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* recreate below */ } }
  const f = DriveApp.createFolder('Back the Pack — Photos');
  props.setProperty('PHOTO_FOLDER_ID', f.getId());
  return f;
}

function savePhoto_(dataUrl, name) {
  const m = String(dataUrl || '').match(/^data:(image\/(?:png|jpe?g|webp));base64,(.+)$/);
  if (!m) throw new Error('Please upload a JPG or PNG photo.');
  const bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > 5 * 1024 * 1024) throw new Error('That photo is too large.');
  const file = photoFolder_().createFile(Utilities.newBlob(bytes, m[1], name + '.' + (m[1].split('/')[1] || 'jpg')));
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {
    throw new Error('Photo saved but could not be made public. This Google account may block link sharing — run the project from a non-school account.');
  }
  return 'https://lh3.googleusercontent.com/d/' + file.getId() + '=w800';
}

/** Photo shown to the public only after consent + approval. */
function publicPhoto_(p) {
  return (p.PhotoUrl && truthy_(p.Consent) && p.PhotoStatus === 'approved') ? p.PhotoUrl : '';
}
