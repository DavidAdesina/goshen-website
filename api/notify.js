'use strict';
/**
 * Emails to David (through Amazon SNS) whenever something is posted or changed, so nothing
 * reaches the website without him knowing. In the tests and the demo the messages are kept
 * in a list instead.
 */

/** SNS only accepts plain letters in a subject line, under 100 characters. */
function asciiSubject(s) {
  let t = String(s).normalize('NFD').replace(/[\u0300-\u036F]/g, '')
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014]/g, '-')
    .replace(/[^\x20-\x7E]/g, '').replace(/\s+/g, ' ').trim();
  if (t.length > 99) t = `${t.slice(0, 96)}...`;
  return /^[A-Za-z0-9]/.test(t) ? t : `Goshen website: ${t}`.slice(0, 99);
}

function createSnsNotify({ topicArn, client, sdk, log = console }) {
  return async (subject, text) => {
    try {
      await client.send(new sdk.PublishCommand({ TopicArn: topicArn, Subject: asciiSubject(subject), Message: text }));
    } catch (err) {
      // An email failing must never stop the Pastor's announcement from being saved.
      log.error(JSON.stringify({ event: 'notify-failed', error: err.message }));
    }
  };
}

function createListNotify() {
  const sent = [];
  const notify = async (subject, text) => { sent.push({ subject: asciiSubject(subject), text, at: new Date().toISOString() }); };
  notify.sent = sent;
  return notify;
}

module.exports = { createSnsNotify, createListNotify, asciiSubject };
