
function doPost(e) {
  var lock = LockService.getScriptLock();

  try {
    lock.waitLock(30000);

    // Parse incoming request before accessing any particular worksheet.
    var data = JSON.parse(e.postData.contents || '{}');

    // ================= AUTHENTICATION ACTIVITY LOGGING =================

    if (data.action === 'logEvent') {

      var allowedEvents = [
        'LOGIN',
        'LOGOUT',
        'SET_PASSWORD',
        'PASSWORD_RESET_REQUEST',
        'EMAIL_AUTHORIZATION_CHECK',
        'AUTHORIZATION'
      ];

      var allowedStatuses = ['SUCCESS', 'FAILED', 'BLOCKED'];

      var eventName = String(data.event || '').trim();
      var status = String(data.status || '').trim().toUpperCase();

      if (allowedEvents.indexOf(eventName) === -1) {
        throw new Error('Invalid activity event.');
      }

      if (allowedStatuses.indexOf(status) === -1) {
        throw new Error('Invalid activity status.');
      }

      var ss = SpreadsheetApp.openById(
        '1nYaPER6zwKAmA03P804xaoDDe7j58rLkZ1WztXI_N6w'
      );

      var logSheet = ss.getSheetByName('.logs');

      // Create worksheet and headers automatically if missing.
      if (!logSheet) {
        logSheet = ss.insertSheet('.logs');

        logSheet.appendRow([
          'Timestamp',
          'Event ID',
          'Email',
          'Event',
          'Status',
          'Reason',
          'Session ID',
          'User Agent',
          'Source',
          'Metadata'
        ]);

        logSheet.setFrozenRows(1);
      }

      var metadata = data.metadata || {};

      var logRow = [
        new Date(),
        Utilities.getUuid(),
        String(data.email || '').trim().toLowerCase().slice(0, 254),
        eventName,
        status,
        String(data.reason || '').slice(0, 200),
        String(data.sessionId || '').slice(0, 100),
        String(data.userAgent || '').slice(0, 300),
        String(data.source || 'Website').slice(0, 100),
        JSON.stringify(metadata).slice(0, 2000)
      ];

      logSheet.appendRow(logRow);

      return ContentService
        .createTextOutput(JSON.stringify({
          success: true,
          action: 'logEvent'
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // ================= SIGNED SAVED RECORDS API =================

    if (data.action === 'savedRecordsProxy') {
      var proxyResult = handleSavedRecordsProxy_(data);
      return ContentService
        .createTextOutput(JSON.stringify(proxyResult))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // Keep legacy browser writes available only during the coordinated
    // migration window. Disable with Script Property after the website
    // has fully moved to the signed Vercel API.
    var legacyWritesEnabled = PropertiesService.getScriptProperties()
      .getProperty('SAVED_RECORDS_LEGACY_WRITES_ENABLED');
    if (legacyWritesEnabled === 'false') {
      throw savedRecordsError_(410, 'Direct legacy writes are disabled. Use the Saved Records API.');
    }

    // ================= EXISTING KUNDALI ENTRY LOGIC =================

    var sheet = SpreadsheetApp
      .openById('1nYaPER6zwKAmA03P804xaoDDe7j58rLkZ1WztXI_N6w')
      .getSheetByName('Kundali Entry');

    if (!sheet) {
      throw new Error('Error! Required sheet not found.');
    }


    // Common data for columns B to J
    var rowData = [
      data.name || '',
      data.dob || '',
      data.tob || '',
      data.pob || '',
      data.lat || '',
      data.lon || '',
      data.tz || '',
      data.tags || '',
      data.desc || ''
    ];

    // ================= UPDATE EXISTING RECORD =================

    if (data.action === 'update') {

      var recordId = String(data.id || '').trim();
      var lastRow = sheet.getLastRow();

      if (!recordId || lastRow < 2) {
        throw new Error('Record ID not found.');
      }

      // Search permanent IDs in Column A
      var ids = sheet
        .getRange(2, 1, lastRow - 1, 1)
        .getDisplayValues();

      var rowIndex = ids.findIndex(function(row) {
        return String(row[0]).trim() === recordId;
      });

      if (rowIndex === -1) {
        throw new Error('No existing record found for ID: ' + recordId);
      }

      // Actual sheet row (header is row 1)
      var targetRow = rowIndex + 2;

      // Update columns B:J only. Preserve original ID in column A.
      sheet.getRange(targetRow, 2, 1, 9).setValues([rowData]);

      return ContentService
        .createTextOutput(JSON.stringify({
          success: true,
          action: 'update',
          id: recordId
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // ================= SAVE NEW RECORD =================

    var uniqueId = generateUniqueId_(sheet);

    sheet.appendRow([
      uniqueId,
      ...rowData
    ]);

    // Legacy callers do not provide a trusted owner identity.
    // Preserve their historical shared visibility by marking the record ALL.
    // Column K (position 11) is intentionally left untouched.
    sheet.getRange(sheet.getLastRow(), 12).setValue('ALL');

    return ContentService
      .createTextOutput(JSON.stringify({
        success: true,
        action: 'save',
        id: uniqueId
      }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (error) {
    return ContentService
      .createTextOutput(JSON.stringify({
        success: false,
        error: error.message || error.toString(),
        statusCode: Number(error.statusCode) || 500
      }))
      .setMimeType(ContentService.MimeType.JSON);

  } finally {
    if (lock.hasLock()) {
      lock.releaseLock();
    }
  }
}



/* ================= SIGNED SAVED RECORDS OWNERSHIP API ================= */

function savedRecordsError_(statusCode, message) {
  var error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function verifySavedRecordsEnvelope_(envelope) {
  var timestampText = String(envelope.timestamp || '');
  var timestamp = Number(timestampText);
  var nonce = String(envelope.nonce || '');
  var signature = String(envelope.signature || '').toLowerCase();
  var secret = PropertiesService.getScriptProperties()
    .getProperty('SAVED_RECORDS_HMAC_SECRET');

  if (!secret || String(secret).length < 32) {
    throw savedRecordsError_(503, 'Saved Records signing secret is not configured.');
  }
  if (!/^\d{13}$/.test(timestampText) || !isFinite(timestamp) ||
      Math.abs(Date.now() - timestamp) > 5 * 60 * 1000) {
    throw savedRecordsError_(401, 'Saved Records request timestamp is invalid or expired.');
  }
  if (!/^[A-Za-z0-9-]{16,100}$/.test(nonce) || !/^[a-f0-9]{64}$/.test(signature)) {
    throw savedRecordsError_(401, 'Saved Records request signature is invalid.');
  }
  if (!envelope.payload || typeof envelope.payload !== 'object' ||
      Array.isArray(envelope.payload)) {
    throw savedRecordsError_(400, 'Saved Records request payload is invalid.');
  }

  var signedText = timestampText + '\n' + nonce + '\n' + JSON.stringify(envelope.payload);
  var signatureBytes = Utilities.computeHmacSha256Signature(signedText, secret);
  var expected = signatureBytes.map(function(byte) {
    return ('0' + (byte & 255).toString(16)).slice(-2);
  }).join('');

  var mismatch = expected.length ^ signature.length;
  for (var i = 0; i < Math.max(expected.length, signature.length); i++) {
    mismatch |= (expected.charCodeAt(i) || 0) ^ (signature.charCodeAt(i) || 0);
  }
  if (mismatch !== 0) {
    throw savedRecordsError_(401, 'Saved Records request signature could not be verified.');
  }

  var cache = CacheService.getScriptCache();
  var nonceKey = 'JA_SR_NONCE_' + Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, nonce)
  ).slice(0, 40);
  if (cache.get(nonceKey)) {
    throw savedRecordsError_(409, 'Saved Records request was already processed.');
  }
  cache.put(nonceKey, '1', 600);
}

function savedRecordsActor_(actor) {
  actor = actor || {};
  var uid = String(actor.uid || '').trim();
  var email = String(actor.email || '').trim().toLowerCase();
  var isAdmin = actor.isAdmin === true;

  if (uid && (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw savedRecordsError_(401, 'Signed-in Saved Records identity is invalid.');
  }
  if (!uid && (email || isAdmin)) {
    throw savedRecordsError_(401, 'Anonymous Saved Records identity is invalid.');
  }
  if (isAdmin && !uid) {
    throw savedRecordsError_(401, 'Administrator identity is invalid.');
  }
  return { uid: uid, email: email, isAdmin: isAdmin };
}

function savedRecordsOwner_(value) {
  var owner = String(value || '').trim().toLowerCase();
  return (!owner || owner === 'all') ? 'ALL' : owner;
}

function savedRecordsIsShared_(owner) {
  return savedRecordsOwner_(owner) === 'ALL';
}

function savedRecordsCanUpdate_(owner, actor) {
  var normalizedOwner = savedRecordsOwner_(owner);
  return actor.isAdmin === true ||
    (!!actor.email && normalizedOwner !== 'ALL' && normalizedOwner === actor.email);
}

function savedRecordsSheet_() {
  var sheet = SpreadsheetApp
    .openById('1nYaPER6zwKAmA03P804xaoDDe7j58rLkZ1WztXI_N6w')
    .getSheetByName('Kundali Entry');
  if (!sheet) throw savedRecordsError_(503, 'Required Kundali Entry worksheet was not found.');
  return sheet;
}

function savedRecordsRecordFromRow_(row, actor) {
  var owner = savedRecordsOwner_(row[11]);
  return {
    id: String(row[0] || ''),
    name: String(row[1] || ''),
    dob: String(row[2] || ''),
    tob: String(row[3] || ''),
    pob: String(row[4] || ''),
    lat: String(row[5] || ''),
    lon: String(row[6] || ''),
    tz: String(row[7] || ''),
    tags: String(row[8] || ''),
    desc: String(row[9] || ''),
    owner: owner,
    canUpdate: savedRecordsCanUpdate_(owner, actor)
  };
}

function enforceAnonymousSavedRecordLimit_(ip) {
  var properties = PropertiesService.getScriptProperties();
  var configuredLimit = Number(properties.getProperty('SAVED_RECORDS_ANON_SAVE_LIMIT') || 5);
  var configuredWindow = Number(properties.getProperty('SAVED_RECORDS_ANON_SAVE_WINDOW_SECONDS') || 600);
  var limit = Math.max(1, Math.min(20, configuredLimit || 5));
  var windowSeconds = Math.max(60, Math.min(3600, configuredWindow || 600));
  var source = String(ip || 'unknown').slice(0, 100);
  var ipHash = Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, source)
  ).slice(0, 40);
  var key = 'JA_SR_ANON_SAVE_' + ipHash;
  var cache = CacheService.getScriptCache();
  var count = Number(cache.get(key) || 0);
  if (count >= limit) {
    throw savedRecordsError_(429, 'Too many anonymous saves. Please try again later.');
  }
  cache.put(key, String(count + 1), windowSeconds);
}

function handleSavedRecordsProxy_(envelope) {
  verifySavedRecordsEnvelope_(envelope);
  var payload = envelope.payload || {};
  var actor = savedRecordsActor_(payload.actor);
  var operation = String(payload.operation || '').trim().toLowerCase();
  var sheet = savedRecordsSheet_();

  if (operation === 'list') {
    var lastRow = sheet.getLastRow();
    var records = [];
    if (lastRow >= 2) {
      var rows = sheet.getRange(2, 1, lastRow - 1, 12).getDisplayValues();
      rows.forEach(function(row) {
        if (!row[1]) return;
        var owner = savedRecordsOwner_(row[11]);
        var shared = savedRecordsIsShared_(owner);
        var readable = actor.isAdmin || shared || (!!actor.email && owner === actor.email);
        if (readable) records.push(savedRecordsRecordFromRow_(row, actor));
      });
    }
    return { success: true, action: 'list', records: records, count: records.length };
  }

  var input = payload.record || {};
  var rowData = [
    String(input.name || '').slice(0, 250),
    String(input.dob || '').slice(0, 40),
    String(input.tob || '').slice(0, 40),
    String(input.pob || '').slice(0, 300),
    String(input.lat || '').slice(0, 50),
    String(input.lon || '').slice(0, 50),
    String(input.tz || '').slice(0, 100),
    String(input.tags || '').slice(0, 2000),
    String(input.desc || '').slice(0, 50000)
  ];
  if (!rowData[0]) throw savedRecordsError_(400, 'A name is required to save a Kundali record.');

  if (operation === 'save') {
    if (!actor.email) enforceAnonymousSavedRecordLimit_(payload.ip);
    var uniqueId = generateUniqueId_(sheet);
    sheet.appendRow([uniqueId].concat(rowData));
    var newRow = sheet.getLastRow();
    // Column K is intentionally untouched; ownership is fixed at position L.
    var newOwner = actor.isAdmin ? 'ALL' : (actor.email || 'ALL');
    sheet.getRange(newRow, 12).setValue(newOwner);
    var savedRow = [uniqueId].concat(rowData);
    savedRow[11] = newOwner;
    return {
      success: true,
      action: 'save',
      id: uniqueId,
      record: savedRecordsRecordFromRow_(savedRow, actor)
    };
  }

  if (operation === 'update') {
    if (!actor.email) throw savedRecordsError_(401, 'Please log in to update a saved record.');
    var recordId = String(input.id || '').trim();
    var last = sheet.getLastRow();
    if (!recordId || last < 2) throw savedRecordsError_(404, 'Saved record ID was not found.');
    var ids = sheet.getRange(2, 1, last - 1, 1).getDisplayValues();
    var index = ids.findIndex(function(row) {
      return String(row[0] || '').trim() === recordId;
    });
    if (index < 0) throw savedRecordsError_(404, 'Saved record ID was not found.');
    var targetRow = index + 2;
    var currentOwner = savedRecordsOwner_(sheet.getRange(targetRow, 12).getDisplayValue());
    if (!savedRecordsCanUpdate_(currentOwner, actor)) {
      throw savedRecordsError_(403, 'You can update only records owned by your account. Shared and legacy records are read-only.');
    }
    sheet.getRange(targetRow, 2, 1, 9).setValues([rowData]);
    var updatedRow = [recordId].concat(rowData);
    updatedRow[11] = currentOwner;
    return {
      success: true,
      action: 'update',
      id: recordId,
      record: savedRecordsRecordFromRow_(updatedRow, actor)
    };
  }

  throw savedRecordsError_(400, 'Unsupported signed Saved Records operation.');
}

// Generates a unique DDMMYYYYHHMMSS ID.
// If already used, advances by one second until unique.
function generateUniqueId_(sheet) {
  var lastRow = sheet.getLastRow();
  var existingIds = new Set();

  if (lastRow >= 2) {
    var values = sheet
      .getRange(2, 1, lastRow - 1, 1)
      .getDisplayValues();

    values.forEach(function(row) {
      if (row[0]) {
        existingIds.add(String(row[0]));
      }
    });
  }

  var candidate = new Date();

  while (true) {
    var id = Utilities.formatDate(
      candidate,
      Session.getScriptTimeZone(),
      "ddMMyyyyHHmmss"
    );

    if (!existingIds.has(id)) {
      return id;
    }

    candidate = new Date(candidate.getTime() + 1000);
  }
}

// NEW: Function to send data BACK to your website for autocomplete

function doGet(e) {

  // ================= EMAIL AUTHORIZATION CHECK =================

  if (e && e.parameter && e.parameter.action === 'verifyEmail') {

    var callback = String(e.parameter.callback || '');

    // Accept only a valid JavaScript callback name.
    if (!/^[a-zA-Z_$][0-9a-zA-Z_$]*$/.test(callback)) {
      return ContentService
        .createTextOutput('/* Invalid callback */')
        .setMimeType(ContentService.MimeType.JAVASCRIPT);
    }

    var email = String(e.parameter.email || '').trim().toLowerCase();

    var result = verifyAuthorizedEmail_(email);

    return ContentService
      .createTextOutput(callback + '(' + JSON.stringify(result) + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  // Public legacy reads remain enabled only during migration. Once every
  // browser consumer uses the signed Vercel endpoint, set this property
  // to false to stop exposing the full sheet through the public GET route.
  var legacyReadsEnabled = PropertiesService.getScriptProperties()
    .getProperty('SAVED_RECORDS_LEGACY_PUBLIC_READS_ENABLED');
  if (legacyReadsEnabled === 'false') {
    return ContentService
      .createTextOutput(JSON.stringify({
        success: false,
        error: 'Public legacy reads are disabled. Use the Saved Records API.',
        statusCode: 410
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  // ================= EXISTING AUTOCOMPLETE CODE =================

  try {

    var ss = SpreadsheetApp.openById(
      "1nYaPER6zwKAmA03P804xaoDDe7j58rLkZ1WztXI_N6w"
    );

    // Explicitly access the birth-details worksheet
    var sheet = ss.getSheetByName("Kundali Entry");

    if (!sheet) {
      throw new Error("Birth data worksheet not found.");
    }

    var data = sheet.getDataRange().getDisplayValues();
    var result = [];

    for (var i = 1; i < data.length; i++) {
      var row = data[i];

      if (row[1]) {
        result.push({
          id: row[0] || '',
          name: row[1] || '',
          dob: row[2] || '',
          tob: row[3] || '',
          pob: row[4] || '',
          lat: row[5] || '',
          lon: row[6] || '',
          tz: row[7] || '',
          tags: row[8] || '',
          desc: row[9] || ''
        });
      }
    }

    return ContentService
      .createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (error) {
    return ContentService
      .createTextOutput(JSON.stringify({
        error: error.toString()
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}


// ================= EMAIL AUTHORIZATION FUNCTION =================

function verifyAuthorizedEmail_(email) {

  var lock = LockService.getScriptLock();

  try {

    // Basic email validation
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return {
        success: false,
        status: 'invalid_email'
      };
    }

    // Prevent simultaneous requests from bypassing cooldown
    lock.waitLock(10000);

    var properties = PropertiesService.getScriptProperties();

    // Create a unique key for this email without storing it in the key
    var emailHash = Utilities.computeDigest(
      Utilities.DigestAlgorithm.SHA_256,
      email,
      Utilities.Charset.UTF_8
    );

    var requestKey = 'EMAIL_VERIFY_' +
      Utilities.base64EncodeWebSafe(emailHash);

    var now = Date.now();
    var lastRequest = Number(properties.getProperty(requestKey) || 0);

    // Enforce 5-second cooldown for the same email
    var elapsed = now - lastRequest;

    if (elapsed < 5000) {
      return {
        success: false,
        status: 'rate_limited',
        retryAfter: Math.ceil((5000 - elapsed) / 1000)
      };
    }

    // Record this request before checking authorization
    properties.setProperty(requestKey, String(now));

    // Open the specific authorization worksheet
    var sheet = SpreadsheetApp
      .openById('1nYaPER6zwKAmA03P804xaoDDe7j58rLkZ1WztXI_N6w')
      .getSheetByName('.authorized');

    if (!sheet) {
      throw new Error('Authorization worksheet .authorized not found.');
    }

    var lastRow = sheet.getLastRow();

    if (lastRow < 2) {
      return {
        success: true,
        authorized: false,
        status: 'unauthorized'
      };
    }

    // Read columns B and C: Email ID and Status
    var records = sheet.getRange(2, 2, lastRow - 1, 2)
      .getDisplayValues();

    var authorized = records.some(function(row) {

      var storedEmail = String(row[0] || '')
        .trim()
        .toLowerCase();

      var status = String(row[1] || '')
        .trim()
        .toLowerCase();

      return storedEmail === email && status === 'authorized';

    });

    return {
      success: true,
      authorized: authorized,
      status: authorized ? 'authorized' : 'unauthorized'
    };

    } catch (error) {

    console.error('Email verification error:', error);

    return {
      success: false,
      status: 'server_error'
    };

  } finally {

    if (lock.hasLock()) {
      lock.releaseLock();
    }

  }
}
