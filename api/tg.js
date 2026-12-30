'use strict';
/* api/tg.js — webhook Telegram (?secret=…) */
const { run } = require('../lib/vercel');
const cfg = require('../lib/config');
const page = require('../lib/page');
const tgHook = require('../lib/tg-hook');

module.exports = run(async (req, res, S) => {
  if (req.query.secret !== cfg.tgWebhookSecret) return page.text(res, 'forbidden', 403);
  let update = {};
  try { update = JSON.parse(req.raw || '{}'); } catch { update = {}; }
  await tgHook.handleUpdate(update, req);
  void S;
  page.text(res, 'ok');
});
