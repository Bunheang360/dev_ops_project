/**
 * Transactional email templates.
 *
 * Everything here is a plain string builder — no template engine, no MJML, no
 * runtime dependency. There are nine messages, they change rarely, and a build
 * step for nine strings costs more than it saves.
 *
 * Two rules the layout enforces so individual templates cannot get them wrong:
 *
 *  - **Every message ships text as well as HTML.** A mail client that refuses
 *    HTML, a screen reader, and a spam filter scoring the message all read the
 *    text part. A password reset that only exists as a styled button is a reset
 *    that some recipients cannot perform.
 *  - **The link is always visible as a URL, not only as a button.** Corporate
 *    mail gateways routinely rewrite or strip `<a>` targets; a copyable URL
 *    underneath survives that.
 *
 * Colours are hand-mirrored hex of the app's oklch tokens (see
 * frontend/DESIGN.md and frontend/src/styles/globals.css) because mail clients
 * support neither CSS custom properties nor oklch(). They must be updated by
 * hand if the tokens move. Same rule as the app: chrome yellow is the one
 * action, with ink text.
 */

const ACTION = '#f2c21b'; // --color-tab-yellow, the one action
const INK = '#1e1d1a'; // --ink / --text-strong
const MUTED = '#625f58'; // --text-muted
const HAIRLINE = '#d3cfc6'; // --border-subtle
const PAGE = '#f8f6f1'; // --surface (milk acetate)

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

interface LayoutParams {
  title: string;
  /** Paragraphs of body copy, plain text. Rendered into both parts. */
  body: string[];
  action?: { label: string; url: string };
  /** Small print under the action — expiry, "you can ignore this", etc. */
  footnote?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function layout({ title, body, action, footnote }: LayoutParams): { html: string; text: string } {
  const paragraphs = body
    .map(
      (line) =>
        `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${INK}">${escapeHtml(line)}</p>`,
    )
    .join('');

  const button = action
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0">
         <tr><td style="border-radius:4px;background:${ACTION};border:1px solid ${INK}">
           <a href="${escapeHtml(action.url)}"
              style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:${INK};text-decoration:none;border-radius:4px">
             ${escapeHtml(action.label)}
           </a>
         </td></tr>
       </table>
       <p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:${MUTED}">
         If the button does not work, copy this link into your browser:
       </p>
       <p style="margin:0 0 16px;font-size:13px;line-height:1.5;word-break:break-all">
         <a href="${escapeHtml(action.url)}" style="color:${INK}">${escapeHtml(action.url)}</a>
       </p>`
    : '';

  const small = footnote
    ? `<p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:${MUTED}">${escapeHtml(footnote)}</p>`
    : '';

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:${PAGE}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAGE};padding:32px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
             style="max-width:560px;background:#ffffff;border:1px solid ${HAIRLINE};border-radius:6px">
        <tr><td style="padding:28px 32px 0">
          <span style="font-size:16px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:${INK}">WorkSync</span>
        </td></tr>
        <tr><td style="padding:20px 32px 32px">
          <h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;font-weight:600;color:${INK}">${escapeHtml(title)}</h1>
          ${paragraphs}
          ${button}
          ${small}
        </td></tr>
      </table>
      <p style="max-width:560px;margin:16px auto 0;font-size:12px;line-height:1.5;color:${MUTED};text-align:left">
        You are receiving this because someone used this address on WorkSync.
      </p>
    </td></tr>
  </table>
</body></html>`;

  const text = [
    title,
    '',
    ...body,
    ...(action ? ['', `${action.label}: ${action.url}`] : []),
    ...(footnote ? ['', footnote] : []),
    '',
    '— WorkSync',
  ].join('\n');

  return { html, text };
}

export function invitationEmail(params: {
  organizationName: string;
  inviterName: string;
  acceptUrl: string;
  expiresInDays: number;
}): RenderedEmail {
  const { html, text } = layout({
    title: `Join ${params.organizationName} on WorkSync`,
    body: [
      `${params.inviterName} invited you to the ${params.organizationName} workspace.`,
      'WorkSync is where the team plans projects, tracks tasks and writes things down together.',
    ],
    action: { label: 'Accept invitation', url: params.acceptUrl },
    footnote: `This invitation expires in ${params.expiresInDays} days. If you were not expecting it, you can ignore this message — nothing happens until you accept.`,
  });

  return { subject: `${params.inviterName} invited you to ${params.organizationName}`, html, text };
}

export function welcomeEmail(params: {
  name: string;
  organizationName: string;
  verifyUrl?: string;
}): RenderedEmail {
  const { html, text } = layout({
    title: `Welcome to WorkSync, ${params.name}`,
    body: [
      `Your workspace ${params.organizationName} is ready.`,
      params.verifyUrl
        ? 'Confirm this address so we can send you invitations, mentions and account notices.'
        : 'Create your first project and invite the people you work with.',
    ],
    action: params.verifyUrl ? { label: 'Confirm your email', url: params.verifyUrl } : undefined,
  });

  return { subject: 'Welcome to WorkSync', html, text };
}

export function verifyEmail(params: {
  name: string;
  verifyUrl: string;
  expiresInHours: number;
}): RenderedEmail {
  const { html, text } = layout({
    title: 'Confirm your email address',
    body: [
      `Hi ${params.name},`,
      'Confirming your address lets us send you workspace invitations, mentions and security notices.',
    ],
    action: { label: 'Confirm email', url: params.verifyUrl },
    footnote: `This link expires in ${params.expiresInHours} hours.`,
  });

  return { subject: 'Confirm your WorkSync email', html, text };
}

export function passwordResetEmail(params: {
  name: string;
  resetUrl: string;
  expiresInMinutes: number;
}): RenderedEmail {
  const { html, text } = layout({
    title: 'Reset your password',
    body: [
      `Hi ${params.name},`,
      'Someone asked to reset the password on this WorkSync account. If that was you, choose a new one now.',
    ],
    action: { label: 'Choose a new password', url: params.resetUrl },
    footnote: `This link expires in ${params.expiresInMinutes} minutes and can be used once. If you did not ask for it, ignore this email — your current password still works and nothing has changed.`,
  });

  return { subject: 'Reset your WorkSync password', html, text };
}

/**
 * Sent *after* the fact, and never suppressible. This is the message that lets
 * someone whose account was taken over find out at all, so it goes even when the
 * change was legitimate and expected.
 */
export function passwordChangedEmail(params: {
  name: string;
  when: Date;
  ip?: string | null;
  supportUrl: string;
}): RenderedEmail {
  const where = params.ip ? ` from ${params.ip}` : '';

  const { html, text } = layout({
    title: 'Your password was changed',
    body: [
      `Hi ${params.name},`,
      `The password on your WorkSync account was changed on ${params.when.toUTCString()}${where}.`,
      'Every device that was signed in has been signed out. You will need to sign in again.',
    ],
    footnote:
      'If this was not you, reset your password immediately and contact us — whoever made this change no longer has access, but they may have had it before.',
    action: { label: 'Reset your password', url: params.supportUrl },
  });

  return { subject: 'Your WorkSync password was changed', html, text };
}

/**
 * Sent to the **old** address when a change is requested, before anything moves.
 *
 * The confirmation link goes to the new address; this goes to the one that is
 * about to lose the account. If the request was not the owner's, this is the
 * only message they will ever see about it, so it is not suppressible.
 */
export function emailChangeRequestedEmail(params: {
  name: string;
  newEmail: string;
  resetUrl: string;
}): RenderedEmail {
  const { html, text } = layout({
    title: 'Someone asked to change your email address',
    body: [
      `Hi ${params.name},`,
      `A request was made to move your WorkSync account to ${params.newEmail}. Nothing has changed yet — the new address has to be confirmed first.`,
      'If that was you, open the link we sent to the new address. There is nothing to do here.',
    ],
    action: { label: 'Not you? Reset your password', url: params.resetUrl },
    footnote:
      'If you did not request this, reset your password immediately. That signs out every device and cancels the pending change.',
  });

  return { subject: 'Confirm the email change on your WorkSync account', html, text };
}

/** Sent to the old address once a change has actually taken effect. */
export function emailChangedEmail(params: {
  name: string;
  newEmail: string;
  resetUrl: string;
}): RenderedEmail {
  const { html, text } = layout({
    title: 'Your email address was changed',
    body: [
      `Hi ${params.name},`,
      `Your WorkSync account now uses ${params.newEmail}. This address will no longer receive account mail.`,
    ],
    action: { label: 'Not you? Reset your password', url: params.resetUrl },
    footnote:
      'If you did not make this change, reset your password now — the reset link is sent to the new address, so contact us as well.',
  });

  return { subject: 'Your WorkSync email address was changed', html, text };
}

/**
 * Sent when refresh-token reuse is detected — the signature of a stolen session
 * cookie being replayed (see token.service.ts).
 *
 * Worth sending even though it has a false-positive mode: a client that fails to
 * single-flight its refreshes trips the same detector. The message therefore
 * describes what was observed and what was done about it, and does not accuse
 * anyone of anything the server cannot actually know.
 */
export function suspiciousActivityEmail(params: {
  name: string;
  when: Date;
  device: string;
  ip?: string | null;
  resetUrl: string;
}): RenderedEmail {
  const where = params.ip ? ` from ${params.ip}` : '';

  const { html, text } = layout({
    title: 'We ended one of your sessions',
    body: [
      `Hi ${params.name},`,
      `On ${params.when.toUTCString()} a sign-in token for your account was used twice — once by ${params.device}${where}. That can happen when a session is copied to another machine, so we ended that session immediately.`,
      'Nothing else was changed, and your other devices are unaffected.',
      'If this was you — for example you restored a browser session or synced a profile between machines — signing in again is all that is needed.',
    ],
    action: { label: 'Reset your password', url: params.resetUrl },
    footnote:
      'If you do not recognise this, reset your password now. That signs out every device and invalidates anything a copied session was holding.',
  });

  return { subject: 'Security alert: a WorkSync session was ended', html, text };
}

/** Sent when a Google identity is attached to an account that already existed. */
export function oauthLinkedEmail(params: {
  name: string;
  provider: string;
  when: Date;
}): RenderedEmail {
  const { html, text } = layout({
    title: `${params.provider} sign-in was added to your account`,
    body: [
      `Hi ${params.name},`,
      `On ${params.when.toUTCString()} your WorkSync account was linked to ${params.provider}. You can now sign in either way.`,
    ],
    footnote:
      'If you did not do this, reset your password straight away — linking requires access to the mailbox on file.',
  });

  return { subject: `${params.provider} sign-in added to your WorkSync account`, html, text };
}
