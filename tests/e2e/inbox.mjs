/** A public throw-away mailbox (guerrillamail.com). Anyone can read it, so use it only for invented accounts. */
import { randomBytes } from 'node:crypto';

const API = 'https://api.guerrillamail.com/ajax.php';
const text = (html) => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');

export async function openInbox() {
  let session = '';
  const ask = async (query) => {
    const response = await fetch(`${API}?${new URLSearchParams({ ...query, ...(session && { sid_token: session }) })}`);
    if (!response.ok) throw new Error(`The mailbox answered ${response.status}.`);
    return response.json();
  };
  session = (await ask({ f: 'get_email_address' })).sid_token;
  const { email_addr: address } = await ask({ f: 'set_email_user', email_user: `t${randomBytes(8).toString('hex')}`, lang: 'en' });
  const seen = new Set();
  return {
    address,
    /** Waits for the next email with a 6-digit code. */
    async nextCode(waitMs = 45_000) {
      for (const end = Date.now() + waitMs; Date.now() < end; await new Promise((resolve) => setTimeout(resolve, 2000))) {
        const { list = [] } = await ask({ f: 'get_email_list', offset: 0 });
        // The mailbox adds a welcome message of its own.
        const fresh = list.filter((mail) => !/guerrillamail/i.test(mail.mail_from) && !seen.has(mail.mail_id)).sort((a, b) => b.mail_id - a.mail_id);
        if (fresh.length === 0) continue;
        for (const mail of fresh) seen.add(mail.mail_id);
        return { code: /\b(\d{6})\b/.exec(text((await ask({ f: 'fetch_email', email_id: fresh[0].mail_id })).mail_body))[1], subject: fresh[0].mail_subject.replace(/\d{6}/, '######') };
      }
      throw new Error('No email with a code arrived in time.');
    },
  };
}
