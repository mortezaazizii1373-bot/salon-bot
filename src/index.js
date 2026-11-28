// ---------- ابزارها ----------
const pad = n => String(n).padStart(2, '0');
const nowT = () => new Date(Date.now() + 3.5 * 36e5);
const dstr = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const addDays = (d, n) => new Date(d.getTime() + n * 864e5);
const parseD = s => new Date(s + 'T00:00:00Z');
const toMin = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const fromMin = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
const en = s => String(s).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const jf = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const jd = s => jf.format(parseD(s));
const money = n => fa(Number(n).toLocaleString('en-US')) + ' تومان';
const esc = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const btn = (t, d) => ({ text: t, callback_data: d });
const ik = r => ({ inline_keyboard: r });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const normPhone = s => {
  s = en(String(s || '')).replace(/[\s\-()]/g, '');
  const m = s.match(/^(?:\+98|0098|98|0)?(9\d{9})$/);
  return m ? '0' + m[1] : null;
};
const apStart = a => Date.parse(`${a.date}T${a.time}:00Z`);
const apT = a => `🗓 ${jd(a.date)}\n⏰ ساعت ${fa(a.time)}\n💈 ${esc(a.sn)}\n💰 ${money(a.price)}`;

// ---------- تنظیمات و اعتبارسنجی ----------
const DEF = { name: 'آرایشگاه من', phone: '', address: '', open: '10:00', close: '20:00', step: '30', chairs: '1', days: '14', off_weekdays: '5', remind: '3', lead: '30', cancel_hours: '2', max_active: '3' };
const LB = { name: 'نام آرایشگاه', phone: 'تلفن تماس', address: 'آدرس', open: 'ساعت شروع کار (مثل 10:00)', close: 'ساعت پایان کار (مثل 20:00)', step: 'طول هر بازه (دقیقه)', chairs: 'تعداد آرایشگر هم‌زمان', days: 'روزهای آینده قابل رزرو', off_weekdays: 'تعطیلی هفتگی (0=یکشنبه … 5=جمعه 6=شنبه؛ مثل 5 یا 4,5 یا - برای هیچ)', remind: 'یادآوری چند ساعت قبل', lead: 'حداقل فاصله رزرو (دقیقه)', cancel_hours: 'مهلت لغو مشتری (ساعت)', max_active: 'حداکثر نوبت فعال هر مشتری' };
const num = (a, b) => v => /^\d+$/.test(v) && +v >= a && +v <= b;
const hh = v => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const tx = v => v.length > 0 && v.length < 200;
const VAL = { name: tx, phone: tx, address: tx, open: hh, close: hh, step: num(10, 240), chairs: num(1, 20), days: num(1, 60), off_weekdays: v => v === '-' || /^[0-6](,[0-6])*$/.test(v), remind: num(0, 48), lead: num(0, 1440), cancel_hours: num(0, 72), max_active: num(1, 20) };

const defaultData = () => ({
  users: {},
  sv: [
    { id: 1, name: 'اصلاح مو', price: 150000, duration: 30 },
    { id: 2, name: 'اصلاح مو و ریش', price: 250000, duration: 60 },
    { id: 3, name: 'رنگ مو', price: 600000, duration: 90 },
  ],
  aps: [], set: {}, off: [], ss: {}, nid: { s: 4, a: 1 },
});

// ---------- منطق ربات ----------
function createBot(env, storage, init) {
  let D = init;
  const T = env.BOT_TOKEN;
  const ADM = String(env.ADMIN_IDS || '').split(',').map(x => en(x).trim()).filter(Boolean);
  const isAdm = id => ADM.includes(String(id));
  // ذخیره در پایان هر درخواست انجام می‌شود (flush)
  const save = () => {};
  const S = () => ({ ...DEF, ...D.set });
  const setSS = (u, s, d) => { if (s) D.ss[u] = { s, d: d || {} }; else delete D.ss[u]; };

  const tg = (m, b) => fetch(`https://api.telegram.org/bot${T}/${m}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b),
  }).then(r => r.json());
  const send = (c, t, k) => tg('sendMessage', { chat_id: c, text: t, parse_mode: 'HTML', reply_markup: k });
  async function show(c, t, k) {
    if (c.mid) {
      const r = await tg('editMessageText', { chat_id: c.chat, message_id: c.mid, text: t, parse_mode: 'HTML', reply_markup: k });
      if (r.ok || /not modified/.test(r.description || '')) return;
    }
    await send(c.chat, t, k);
  }

  // ---------- ساعت خالی ----------
  const free = (date, sv, s) => {
    const today = dstr(nowT());
    if (date < today || date > dstr(addDays(nowT(), +s.days))) return [];
    if (s.off_weekdays.split(',').filter(Boolean).includes(String(parseD(date).getUTCDay())) || D.off.includes(date)) return [];
    const step = +s.step, dur = Math.ceil(sv.duration / step) * step;
    const iv = D.aps.filter(a => a.date === date && a.status !== 'canceled').map(a => [toMin(a.time), toMin(a.time) + Math.ceil(a.dur / step) * step]);
    const n = nowT(), nm = n.getUTCHours() * 60 + n.getUTCMinutes() + +s.lead, o = [];
    for (let t = toMin(s.open); t + dur <= toMin(s.close); t += step) {
      if (date === today && t < nm) continue;
      if (iv.filter(([a, b]) => a < t + dur && t < b).length < +s.chairs) o.push(fromMin(t));
    }
    return o;
  };

  // ---------- مشتری ----------
  const menu = (c, u) => show(c, `سلام 👋\nبه <b>${esc(S().name)}</b> خوش آمدید.`, ik([
    [btn('💈 رزرو نوبت', 'bk')],
    [btn('📋 نوبت‌های من', 'my'), btn('💰 خدمات و اطلاعات', 'info')],
    ...(isAdm(u) ? [[btn('⚙️ پنل مدیریت', 'a:menu')]] : []),
  ]));
  const pickSv = c => D.sv.length
    ? show(c, 'خدمت مورد نظر را انتخاب کنید:', ik([...D.sv.map(x => [btn(`${x.name} • ${money(x.price)}`, 'sv:' + x.id)]), [btn('🏠 منو', 'm')]]))
    : show(c, 'فعلاً خدمتی ثبت نشده.', ik([[btn('🏠 منو', 'm')]]));
  function pickDay(c, id) {
    const s = S(), wk = s.off_weekdays.split(',').filter(Boolean), rows = [];
    let r = [];
    for (let i = 0; i <= +s.days; i++) {
      const d = addDays(nowT(), i), ds = dstr(d);
      if (D.off.includes(ds) || wk.includes(String(d.getUTCDay()))) continue;
      r.push(btn((i ? (i == 1 ? 'فردا • ' : '') : 'امروز • ') + jd(ds), `d:${id}:${ds}`));
      if (r.length == 2) { rows.push(r); r = []; }
    }
    if (r.length) rows.push(r);
    rows.push([btn('🔙 خدمات', 'bk'), btn('🏠 منو', 'm')]);
    return show(c, 'روز مورد نظر را انتخاب کنید:', ik(rows));
  }
  function pickTime(c, id, date) {
    const sv = D.sv.find(x => x.id == id);
    if (!sv) return pickSv(c);
    const sl = free(date, sv, S()), back = [btn('🔙 انتخاب روز', 'sv:' + id), btn('🏠 منو', 'm')];
    if (!sl.length) return show(c, `😕 برای ${jd(date)} ساعت خالی نداریم.`, ik([back]));
    const rows = [];
    for (let i = 0; i < sl.length; i += 3) rows.push(sl.slice(i, i + 3).map(t => btn(fa(t), `t:${id}:${date}:${t.replace(':', '')}`)));
    rows.push(back);
    return show(c, `🗓 ${jd(date)}\nساعت مورد نظر را انتخاب کنید:`, ik(rows));
  }
  function startConf(c, u, id, date, hm) {
    const x = D.users[u];
    if (!x?.phone) {
      setSS(u, 'phone', { id, date, hm });
      return tg('sendMessage', {
        chat_id: c.chat,
        text: 'برای ثبت نوبت شماره موبایل‌تان لازم است. دکمه زیر را بزنید یا شماره را تایپ کنید:',
        reply_markup: { keyboard: [[{ text: '📱 ارسال شماره من', request_contact: true }], [{ text: '🏠 منوی اصلی' }]], resize_keyboard: true, one_time_keyboard: true },
      });
    }
    return confScreen(c, u, id, date, hm);
  }
  function confScreen(c, u, id, date, hm) {
    const sv = D.sv.find(x => x.id == id), x = D.users[u];
    if (!sv) return menu(c, u);
    return show(c, `<b>تایید نهایی نوبت</b>\n\n💈 ${esc(sv.name)}\n🗓 ${jd(date)}\n⏰ ساعت ${fa(hm.slice(0, 2) + ':' + hm.slice(2))}\n💰 ${money(sv.price)}\n👤 ${esc(x.name)} • ${fa(x.phone)}`,
      ik([[btn('✅ تایید و ثبت', `ok:${id}:${date}:${hm}`)], [btn('🔙 تغییر ساعت', `d:${id}:${date}`)], [btn('❌ انصراف', 'm')]]));
  }
  async function book(c, u, id, date, hm) {
    const s = S(), time = hm.slice(0, 2) + ':' + hm.slice(2), x = D.users[u], sv = D.sv.find(v => v.id == id);
    if (!sv || !x?.phone) return menu(c, u);
    if (D.aps.filter(a => a.uid == u && a.status === 'active' && a.date >= dstr(nowT())).length >= +s.max_active)
      return show(c, `حداکثر ${fa(s.max_active)} نوبت فعال می‌توانید داشته باشید.`, ik([[btn('📋 نوبت‌های من', 'my')]]));
    if (!free(date, sv, s).includes(time))
      return show(c, '😕 این ساعت رزرو شد. ساعت دیگری انتخاب کنید.', ik([[btn('🔙 انتخاب ساعت', `d:${id}:${date}`)]]));
    const a = { id: D.nid.a++, uid: u, name: x.name, phone: x.phone, sn: sv.name, price: sv.price, dur: sv.duration, date, time, status: 'active', rem: 0 };
    D.aps.push(a);
    save();
    await show(c, `✅ <b>نوبت شما ثبت شد</b> (کد ${fa(a.id)})\n\n${apT(a)}\n\nقبل از نوبت یادآوری می‌شود.`,
      ik([[btn('📋 نوبت‌های من', 'my'), btn('🏠 منو', 'm')]]));
    for (const ad of ADM)
      await send(ad, `🆕 <b>نوبت جدید</b> (کد ${fa(a.id)})\n👤 ${esc(a.name)} • ${fa(a.phone)}\n${apT(a)}`).catch(() => {});
  }
  function myAps(c, u) {
    const r = D.aps.filter(a => a.uid == u && a.status === 'active' && a.date >= dstr(nowT())).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    if (!r.length) return show(c, 'نوبت فعالی ندارید.', ik([[btn('💈 رزرو نوبت', 'bk'), btn('🏠 منو', 'm')]]));
    return show(c, '📋 <b>نوبت‌های شما</b>\n\n' + r.map(a => `<b>کد ${fa(a.id)}</b>\n${apT(a)}`).join('\n\n'),
      ik([...r.map(a => [btn(`❌ لغو نوبت ${fa(a.id)}`, 'cx:' + a.id)]), [btn('🏠 منو', 'm')]]));
  }
  async function ucancel(c, u, id) {
    const s = S(), a = D.aps.find(x => x.id == id && x.uid == u && x.status === 'active');
    if (!a) return myAps(c, u);
    if (apStart(a) - nowT().getTime() < +s.cancel_hours * 36e5)
      return show(c, `⛔ لغو فقط تا ${fa(s.cancel_hours)} ساعت قبل از نوبت ممکن است.${s.phone ? '\nتماس: ' + fa(esc(s.phone)) : ''}`, ik([[btn('🔙 بازگشت', 'my')]]));
    a.status = 'canceled';
    save();
    for (const ad of ADM)
      await send(ad, `❌ <b>لغو توسط مشتری</b>\n👤 ${esc(a.name)} • ${fa(a.phone)}\n${apT(a)}`).catch(() => {});
    return show(c, '✅ نوبت لغو شد.', ik([[btn('📋 نوبت‌های من', 'my'), btn('🏠 منو', 'm')]]));
  }
  function info(c) {
    const s = S(), wk = s.off_weekdays.split(',').filter(Boolean).map(d => ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'][d]);
    return show(c, `<b>${esc(s.name)}</b>\n⏰ ${fa(s.open)} تا ${fa(s.close)}${wk.length ? '\n🚫 تعطیل: ' + wk.join('، ') : ''}${s.address ? '\n📍 ' + esc(s.address) : ''}${s.phone ? '\n📞 ' + fa(esc(s.phone)) : ''}\n\n<b>خدمات و قیمت‌ها</b>\n` + D.sv.map(x => `• ${esc(x.name)} — ${money(x.price)} (${fa(x.duration)} دقیقه)`).join('\n'),
      ik([[btn('💈 رزرو نوبت', 'bk'), btn('🏠 منو', 'm')]]));
  }

  // ---------- مدیر ----------
  const aMenu = c => show(c, '⚙️ <b>پنل مدیریت</b>', ik([
    [btn('📅 امروز', 'a:today'), btn('📅 فردا', 'a:tom')],
    [btn('🗓 انتخاب روز', 'a:pd')],
    [btn('💈 خدمات', 'a:svc'), btn('🛠 تنظیمات', 'a:set')],
    [btn('🚫 روزهای تعطیل', 'a:off'), btn('📢 پیام همگانی', 'a:bc')],
    [btn('📊 آمار', 'a:st')],
    [btn('🏠 منوی اصلی', 'm')],
  ]));
  const aDay = (c, d) => {
    const r = D.aps.filter(a => a.date === d && a.status !== 'canceled').sort((a, b) => a.time.localeCompare(b.time));
    return show(c, `📅 <b>${jd(d)}</b>\n` + (r.length ? fa(r.length) + ' نوبت' : 'نوبتی ثبت نشده.'),
      ik([...r.map(a => [btn(`${a.status === 'done' ? '✅' : '⏰'} ${fa(a.time)} • ${a.name} • ${a.sn}`, 'a:ap:' + a.id)]), [btn('🔙 پنل', 'a:menu')]]));
  };
  const aAp = (c, id) => {
    const a = D.aps.find(x => x.id == id);
    if (!a) return aMenu(c);
    return show(c, `<b>نوبت ${fa(id)}</b> (${{ active: 'فعال', done: 'انجام‌شده', canceled: 'لغوشده' }[a.status]})\n👤 ${esc(a.name)}\n📞 ${fa(a.phone)}\n${apT(a)}`,
      ik([...(a.status === 'active' ? [[btn('✅ انجام شد', 'a:dn:' + id), btn('❌ لغو نوبت', 'a:cx:' + id)]] : []), [btn('🔙 بازگشت', 'a:day:' + a.date)]]));
  };
  const aSvc = c => show(c, '💈 <b>خدمات</b>\nبرای حذف روی خدمت بزنید:', ik([
    ...D.sv.map(x => [btn(`🗑 ${x.name} • ${money(x.price)} • ${fa(x.duration)}د`, 'a:sd:' + x.id)]),
    [btn('➕ افزودن خدمت', 'a:sa')], [btn('🔙 پنل', 'a:menu')],
  ]));
  const aSet = c => { const s = S(); return show(c, '🛠 <b>تنظیمات</b>', ik([...Object.keys(LB).map(k => [btn(`${LB[k].split(' (')[0]}: ${fa(s[k] || '-')}`, 'a:se:' + k)]), [btn('🔙 پنل', 'a:menu')]])); };
  const aOff = c => {
    const rows = []; let r = [];
    for (let i = 0; i < 30; i++) {
      const ds = dstr(addDays(nowT(), i));
      r.push(btn((D.off.includes(ds) ? '🚫 ' : '') + jd(ds), 'a:ot:' + ds));
      if (r.length == 2) { rows.push(r); r = []; }
    }
    if (r.length) rows.push(r);
    rows.push([btn('🔙 پنل', 'a:menu')]);
    return show(c, '🚫 روزهایی که می‌خواهید تعطیل (یا دوباره باز) شوند را بزنید:', ik(rows));
  };
  const aSt = c => {
    const t = dstr(nowT()), dn = D.aps.filter(a => a.status === 'done');
    return show(c, `📊 <b>آمار</b>\n👥 مشتریان: ${fa(Object.keys(D.users).length)}\n📅 نوبت امروز: ${fa(D.aps.filter(a => a.date === t && a.status !== 'canceled').length)}\n⏳ پیش‌رو: ${fa(D.aps.filter(a => a.date >= t && a.status === 'active').length)}\n✅ انجام‌شده: ${fa(dn.length)}\n💰 درآمد: ${money(dn.reduce((s, a) => s + a.price, 0))}\n❌ لغوشده: ${fa(D.aps.filter(a => a.status === 'canceled').length)}`,
      ik([[btn('🔙 پنل', 'a:menu')]]));
  };
  async function aCb(c, u, [x, y]) {
    switch (x) {
      case 'menu': setSS(u); return aMenu(c);
      case 'today': return aDay(c, dstr(nowT()));
      case 'tom': return aDay(c, dstr(addDays(nowT(), 1)));
      case 'pd': {
        const rows = []; let r = [];
        for (let i = 0; i < 14; i++) {
          const ds = dstr(addDays(nowT(), i));
          r.push(btn(jd(ds), 'a:day:' + ds));
          if (r.length == 2) { rows.push(r); r = []; }
        }
        return show(c, 'روز را انتخاب کنید:', ik([...rows, [btn('🔙 پنل', 'a:menu')]]));
      }
      case 'day': return aDay(c, y);
      case 'ap': return aAp(c, y);
      case 'dn': { const a = D.aps.find(v => v.id == y); if (a) a.status = 'done'; save(); return aAp(c, y); }
      case 'cx': {
        const a = D.aps.find(v => v.id == y && v.status === 'active');
        if (a) {
          a.status = 'canceled'; save();
          await send(a.uid, `❌ متأسفانه نوبت شما لغو شد:\n${apT(a)}\n\nبرای رزرو مجدد /start را بزنید.`).catch(() => {});
        }
        return aDay(c, a ? a.date : dstr(nowT()));
      }
      case 'svc': return aSvc(c);
      case 'sd': D.sv = D.sv.filter(v => v.id != y); save(); return aSvc(c);
      case 'sa': setSS(u, 'sa_name'); return send(c.chat, '➕ نام خدمت را بفرستید (انصراف: /cancel):');
      case 'set': return aSet(c);
      case 'se': setSS(u, 'set:' + y); return send(c.chat, `✏️ مقدار جدید «${LB[y]}» را بفرستید (انصراف: /cancel):`);
      case 'off': return aOff(c);
      case 'ot': D.off = D.off.includes(y) ? D.off.filter(v => v !== y) : [...D.off, y]; save(); return aOff(c);
      case 'bc': setSS(u, 'bc'); return send(c.chat, '📢 متن پیام همگانی را بفرستید (انصراف: /cancel):');
      case 'st': return aSt(c);
    }
  }

  // ---------- دریافت ----------
  async function onCb(q) {
    const u = q.from.id, c = { chat: q.message.chat.id, mid: q.message.message_id };
    tg('answerCallbackQuery', { callback_query_id: q.id });
    const [a, ...p] = q.data.split(':');
    if (a === 'a') return isAdm(u) ? aCb(c, u, p) : 0;
    setSS(u);
    switch (a) {
      case 'm': return menu(c, u);
      case 'bk': return pickSv(c);
      case 'sv': return pickDay(c, p[0]);
      case 'd': return pickTime(c, p[0], p[1]);
      case 't': return startConf(c, u, p[0], p[1], p[2]);
      case 'ok': return book(c, u, p[0], p[1], p[2]);
      case 'my': return myAps(c, u);
      case 'cx': return ucancel(c, u, +p[0]);
      case 'info': return info(c);
    }
  }
  async function onMsg(m) {
    if (m.chat.type !== 'private') return;
    const u = m.from.id, c = { chat: m.chat.id }, t = (m.text || '').trim();
    D.users[u] = D.users[u] || { name: m.from.first_name || 'مشتری', phone: '' };
    if (/^\/(start|menu|cancel)/.test(t) || t === '🏠 منوی اصلی') {
      setSS(u);
      await tg('sendMessage', { chat_id: c.chat, text: '🏠', reply_markup: { remove_keyboard: true } });
      return menu(c, u);
    }
    if (t === '/admin') return isAdm(u) ? aMenu(c) : send(c.chat, 'دسترسی ندارید.');
    const ss = D.ss[u];
    if (!ss) return menu(c, u);
    if (ss.s === 'phone') {
      let ph = null, nm = m.from.first_name || 'مشتری';
      if (m.contact) { if (m.contact.user_id === u) { ph = normPhone(m.contact.phone_number); nm = m.contact.first_name || nm; } }
      else ph = normPhone(t);
      if (!ph) return send(c.chat, 'شماره معتبر نیست (مثل 09123456789) یا دکمه ارسال شماره را بزنید.');
      Object.assign(D.users[u], { phone: ph, name: nm });
      setSS(u);
      await tg('sendMessage', { chat_id: c.chat, text: '✅ شماره ذخیره شد.', reply_markup: { remove_keyboard: true } });
      return confScreen(c, u, ss.d.id, ss.d.date, ss.d.hm);
    }
    if (!isAdm(u)) { setSS(u); return menu(c, u); }
    if (ss.s === 'sa_name') { if (!tx(t)) return send(c.chat, 'نام معتبر نیست.'); setSS(u, 'sa_price', { name: t }); return send(c.chat, '💰 قیمت به تومان (فقط عدد):'); }
    if (ss.s === 'sa_price') {
      const v = en(t).replace(/[,٬\s]/g, '');
      if (!/^\d+$/.test(v)) return send(c.chat, 'فقط عدد بفرستید.');
      setSS(u, 'sa_dur', { ...ss.d, price: +v });
      return send(c.chat, '⏱ مدت خدمت به دقیقه (مثلاً 30):');
    }
    if (ss.s === 'sa_dur') {
      const v = en(t);
      if (!num(5, 600)(v)) return send(c.chat, 'عدد بین ۵ تا ۶۰۰ بفرستید.');
      D.sv.push({ id: D.nid.s++, name: ss.d.name, price: ss.d.price, duration: +v });
      setSS(u); save();
      await send(c.chat, '✅ خدمت اضافه شد.');
      return aSvc(c);
    }
    if (ss.s.startsWith('set:')) {
      const k = ss.s.slice(4), v = ['name', 'phone', 'address'].includes(k) ? t : en(t);
      if (!VAL[k]?.(v)) return send(c.chat, 'مقدار نامعتبر است. دوباره بفرستید یا /cancel.');
      D.set[k] = v === '-' ? '' : v;
      setSS(u); save();
      await send(c.chat, '✅ ذخیره شد.');
      return aSet(c);
    }
    if (ss.s === 'bc' && t) {
      setSS(u); save();
      await send(c.chat, '📢 ارسال شروع شد...');
      let n = 0;
      for (const id of Object.keys(D.users)) {
        await tg('sendMessage', { chat_id: id, text: t }).then(r => r.ok && n++).catch(() => {});
        await sleep(60);
      }
      return send(c.chat, `📢 برای ${fa(n)} نفر ارسال شد.`);
    }
  }

  // ---------- یادآوری (هر دقیقه از طریق Cron) ----------
  async function remind() {
    const s = S(), n = nowT().getTime();
    for (const a of D.aps) {
      if (a.status !== 'active' || a.rem) continue;
      const d = apStart(a) - n;
      if (d <= 0) { a.rem = 1; continue; }
      if (d <= +s.remind * 36e5) {
        await send(a.uid, `⏰ <b>یادآوری نوبت</b>\n${apT(a)}${S().address ? '\n📍 ' + esc(S().address) : ''}`).catch(() => {});
        a.rem = 1;
      }
    }
    save();
  }

  return {
    update: async u => {
      if (u.callback_query) return onCb(u.callback_query);
      if (u.message) return onMsg(u.message);
    },
    remind,
    flush: () => storage.put('D', D),
  };
}

// ---------- نگهداری داده (Workers KV) ----------
async function withBot(env, fn) {
  const init = (await env.SALON_KV.get('D', 'json')) ?? defaultData();
  const bot = createBot(env, {
    put: (key, value) => env.SALON_KV.put(key, JSON.stringify(value)),
  }, init);
  try {
    await fn(bot);
  } catch (e) {
    console.error('bot error:', e);
  }
  await bot.flush();
}

// ---------- ورودی HTTP و Cron ----------
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);

    // تلگرام اینجا پیام‌ها را می‌فرستد (آدرس شامل توکن است)
    if (url.pathname === '/webhook/' + env.BOT_TOKEN) {
      const update = await req.json();
      ctx.waitUntil(withBot(env, bot => bot.update(update)));
      return new Response('ok');
    }

    // باز کردن آدرس سایت یک‌بار کافی است: ربات به تلگرام وصل می‌شود
    if (url.pathname === '/') {
      const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/setWebhook`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          url: `${url.origin}/webhook/${env.BOT_TOKEN}`,
          allowed_updates: ['message', 'callback_query'],
        }),
      }).then(r => r.json());
      const msg = r.ok
        ? '✅ ربات فعال شد. حالا به ربات در تلگرام /start بفرستید.'
        : '❌ خطا: ' + (r.description || 'نامشخص') + ' (توکن ربات را در تنظیمات بررسی کنید)';
      return new Response(msg, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }

    return new Response('Not found', { status: 404 });
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(withBot(env, bot => bot.remind()));
  },
};
