// Mailzen — Gmail relay (Google Apps Script web app)
//
// Setup:
// 1. Project Settings → Script Properties → add RELAY_SECRET = <the APPS_SCRIPT_SECRET value>
// 2. Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone
// 3. Copy the web app URL that ends in /exec
//
// The secret protects the endpoint. Apps Script cannot read request headers,
// so the secret travels in the JSON body (over HTTPS).

// Script Properties → add key RELAY_SECRET = <long random string>
function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    var secret = PropertiesService.getScriptProperties().getProperty('RELAY_SECRET');
    if (!secret || req.secret !== secret) return json_({ ok: false, code: 'BAD_SECRET' });

    if (req.action === 'ping') {
      return json_({ ok: true, senderEmail: Session.getEffectiveUser().getEmail() });
    }
    if (req.action === 'quota') {
      return json_({ ok: true, remaining: MailApp.getRemainingDailyQuota() });
    }
    if (req.action === 'send') {
      if (MailApp.getRemainingDailyQuota() < 1) return json_({ ok: false, code: 'QUOTA_EXCEEDED' });
      // Sent as you, from your Gmail, under your own name. Nothing else is added.
      var options = {};
      if (req.senderName) options.name = req.senderName;
      // Account emails (password reset codes) have no attachment.
      if (req.attachmentUrl) {
        var resp = UrlFetchApp.fetch(req.attachmentUrl, { muteHttpExceptions: true });
        if (resp.getResponseCode() !== 200) return json_({ ok: false, code: 'ATTACHMENT_FETCH_FAILED' });
        options.attachments = [resp.getBlob().setName(req.attachmentName).setContentType('application/pdf')];
      }
      GmailApp.sendEmail(req.to, req.subject, req.body, options);
      return json_({ ok: true });
    }
    return json_({ ok: false, code: 'BAD_ACTION' });
  } catch (err) {
    return json_({ ok: false, code: 'UNKNOWN' });
  }
}
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
