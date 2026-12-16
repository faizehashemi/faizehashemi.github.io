// Access changes need the approver's code (worker: accessOtpSend / accessOtpCheck). When a save that changes who may do what — a PMS login's
// role, site, pages, password, on / off, a new or deleted login, HRM access — comes back "428 otp_required", cloud.request() opens this window:
// it asks the server to e-mail a 6-digit code to the approver, the desk types the code in, and the same save is sent again with it.
// One code = one save. Resolves with the header value "<id>:<code>", or null when cancelled.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function askAccessCode({ send, verify }) {
    return new Promise((resolve) => {
        const dlg = document.createElement('dialog');
        dlg.className = 'otp-dlg';
        dlg.innerHTML = `<style>
            .otp-dlg { border: 0; border-radius: 16px; padding: 0; width: min(94vw, 440px); box-shadow: 0 24px 70px rgba(0,0,0,.35); font: 14px/1.5 PmsIcons,system-ui, sans-serif; color: #2b1e15; }
            .otp-dlg::backdrop { background: rgba(20, 14, 8, .5); }
            .otp-dlg header { padding: 14px 18px; color: #fff; font-weight: 800; font-size: 16px; background: linear-gradient(135deg, #0b1020, #2b3550); }
            .otp-dlg .b { padding: 14px 18px; display: grid; gap: 10px; }
            .otp-dlg .what { background: #fff4dc; border-radius: 8px; padding: 8px 10px; font-weight: 600; }
            .otp-dlg input { font: 800 26px/1 ui-monospace, monospace; letter-spacing: 10px; text-align: center; padding: 10px; border: 2px solid #d9c49d; border-radius: 10px; width: 100%; box-sizing: border-box; }
            .otp-dlg .msg { min-height: 1.4em; font-weight: 700; color: #a12a2a; } .otp-dlg .msg.ok { color: #1f6f43; }
            .otp-dlg footer { padding: 0 18px 16px; display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
            .otp-dlg button { font: inherit; font-weight: 800; padding: 8px 16px; border-radius: 999px; border: 1px solid #b8931f; background: #fff; color: #7a5410; cursor: pointer; }
            .otp-dlg button.main { background: #9a7414; color: #fff; border-color: #9a7414; } .otp-dlg button:disabled { opacity: .5; cursor: default; }
            .otp-dlg .again { margin-right: auto; }
          </style>
          <header>🔐 Approval code needed</header>
          <div class="b"><div>Changes to logins, roles and access need a code. It is e-mailed to the approver; ask them for it.</div>
            <div class="what">Sending the code…</div>
            <input inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••" aria-label="The 6-digit code" disabled>
            <div class="msg" role="status"></div></div>
          <footer><button type="button" class="again" data-a="again" disabled>Send a new code</button><button type="button" data-a="cancel">Cancel</button><button type="button" class="main" data-a="ok" disabled>Save with code</button></footer>`;
        document.body.appendChild(dlg);
        const $ = (q) => dlg.querySelector(q);
        const inp = $('input'), msg = (t, ok) => { $('.msg').textContent = t; $('.msg').className = `msg${ok ? ' ok' : ''}`; };
        let id = null, busy = false;
        const done = (v) => { dlg.close(); dlg.remove(); resolve(v); };
        const ask = async () => {
            busy = true; $('[data-a="again"]').disabled = true; $('[data-a="ok"]').disabled = true; msg('');
            try {
                const r = await send();
                id = r.id; $('.what').innerHTML = `${esc(r.action)}<br><small style="font-weight:400">Code sent to ${esc(r.to)} · valid 10 minutes, for this change only</small>`;
                inp.disabled = false; inp.value = ''; inp.focus(); msg('');
            } catch (e) { $('.what').textContent = 'The code could not be sent.'; msg(e.message || String(e)); }
            busy = false; $('[data-a="again"]').disabled = false; $('[data-a="ok"]').disabled = !id || inp.value.length !== 6;
        };
        const go = async () => {
            if (busy || !id || !/^\d{6}$/.test(inp.value)) return;
            busy = true; $('[data-a="ok"]').disabled = true; msg('Checking…', true);
            const r = await verify(`${id}:${inp.value}`);   // { ok } | { wrong, message } | { error }
            busy = false;
            if (r.ok) return done(r.value);
            msg(r.message || 'That did not work.'); $('[data-a="ok"]').disabled = false; inp.select();
            if (r.expired) { id = null; inp.disabled = true; $('[data-a="ok"]').disabled = true; }
        };
        inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, '').slice(0, 6); $('[data-a="ok"]').disabled = busy || !id || inp.value.length !== 6; if (inp.value.length === 6) void go(); });
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') void go(); });
        dlg.addEventListener('cancel', (e) => { e.preventDefault(); done(null); });
        dlg.addEventListener('click', (e) => {
            const a = e.target.closest('[data-a]')?.dataset.a;
            if (a === 'cancel') done(null); else if (a === 'again') void ask(); else if (a === 'ok') void go();
        });
        dlg.showModal();
        void ask();
    });
}
