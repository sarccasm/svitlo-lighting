function doPost(event) {
  const reply = result => ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
  const raw = event && event.postData && event.postData.contents;
  if (!raw || raw.length > 25000) return reply({ ok: false });
  let envelope;
  try { envelope = JSON.parse(raw); } catch (_) { return reply({ ok: false }); }
  const { requestId, timestamp, message, signature } = envelope || {};
  const properties = PropertiesService.getScriptProperties();
  const secret = properties.getProperty('ORDER_MAIL_SECRET');
  if (!secret || secret.length < 32 || !/^[0-9a-f-]{36}$/i.test(requestId || '') ||
      !Number.isSafeInteger(timestamp) || Math.abs(Date.now() - timestamp) > 300000 ||
      typeof message !== 'string' || typeof signature !== 'string' || signature.length !== 64) {
    return reply({ ok: false });
  }
  const signed = JSON.stringify([requestId, timestamp, message]);
  const expected = Utilities.computeHmacSha256Signature(signed, secret, Utilities.Charset.UTF_8)
    .map(byte => (byte & 255).toString(16).padStart(2, '0')).join('');
  let difference = 0;
  for (let i = 0; i < expected.length; i++) difference |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  if (difference) return reply({ ok: false });
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(8000)) return reply({ ok: false });
  try {
    const cache = CacheService.getScriptCache();
    if (cache.get(requestId)) return reply({ ok: true });
    MailApp.sendEmail('melnychukviktor251@gmail.com', 'Замовлення Svitlo Lighting', message);
    cache.put(requestId, 'sent', 21600);
    return reply({ ok: true });
  } catch (_) {
    return reply({ ok: false });
  } finally {
    lock.releaseLock();
  }
}
