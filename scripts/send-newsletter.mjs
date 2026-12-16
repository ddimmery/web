#!/usr/bin/env node
/**
 * Email a published blog post to the Listmonk mailing list.
 *
 * Replaces the `publish-to-listmonk` GitHub Action (and its Python helpers) from
 * the old Quarto site. The post comes from the *live* feed at /blog.xml, so only
 * something already deployed can be mailed, and its image URLs are known to the
 * live site. No local build is involved.
 *
 * Usage (normally through `make newsletter`, see the README):
 *   node scripts/send-newsletter.mjs <slug> [options]
 *     --preview        write the email HTML to a temp file; never contacts Listmonk
 *     --test a@b,c@d   save a draft and mail it to these addresses only
 *     --at "YYYY-MM-DD HH:MM"   schedule (this machine's timezone) instead of sending now
 *     --lists 3,4      override LISTMONK_DEFAULT_LIST_ID
 *     --force          send even if a campaign for this post already went out
 *
 * Credentials come from the environment or a gitignored .env (see .env.example).
 */
import { writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { XMLParser } from 'fast-xml-parser';
import { fromHtmlIsomorphic } from 'hast-util-from-html-isomorphic';
import { toHtml } from 'hast-util-to-html';
import { SKIP, visitParents } from 'unist-util-visit-parents';

const SITE = 'https://ddimmery.com';
/** Gmail hides everything past ~102 kB behind a "view entire message" link. */
const GMAIL_CLIP_BYTES = 102_000;
const MAX_IMAGE_WIDTH = 600;

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/* ---------- the post ----------------------------------------------------- */

async function fetchPost(slug) {
  const response = await fetch(`${SITE}/blog.xml`);
  if (!response.ok) throw new Error(`${SITE}/blog.xml returned ${response.status}`);

  const feed = new XMLParser({
    parseTagValue: false,
    isArray: (name) => name === 'item',
  }).parse(await response.text());

  const url = `${SITE}/posts/${slug}/`;
  const item = feed.rss.channel.item.find((entry) => entry.link === url);
  if (!item) {
    throw new Error(`${url} is not in the live feed. Is it still a draft, or not deployed yet?`);
  }
  if (!item['content:encoded']) throw new Error(`${url} has no body in the live feed.`);

  return {
    url,
    title: item.title,
    description: item.description ?? '',
    html: item['content:encoded'],
  };
}

/* ---------- email HTML ---------------------------------------------------
   Mail clients drop stylesheets, CSS custom properties, inline SVG and ids, so
   everything the site does with those is either inlined here or removed. */

const STYLES = {
  a: 'color:#ba0020',
  blockquote: 'margin:1em 0;padding-left:1em;border-left:3px solid #c4c7cc;color:#3e4145',
  code: 'font-family:ui-monospace,Menlo,Consolas,monospace;font-size:0.9em',
  hr: 'margin:2em 0;border:none;border-top:1px solid #c4c7cc',
  img: 'max-width:100%;height:auto',
  pre: 'padding:1em;background:#f1f2f4;white-space:pre-wrap;word-wrap:break-word',
  table: 'border-collapse:collapse',
  td: 'padding:0.25em 0.6em;border:1px solid #e1e3e6',
  th: 'padding:0.25em 0.6em;border:1px solid #e1e3e6;text-align:left',
};

/** The only attributes worth keeping; classes, ids and data-* are site plumbing. */
const KEEP = new Set(['href', 'src', 'alt', 'title', 'width', 'colSpan', 'rowSpan', 'start']);

/** Shiki's `--shiki-light:#a00;--shiki-light-font-weight:bold` as plain CSS. */
function shikiLight(style) {
  return [...style.matchAll(/--shiki-light(?:-([a-z-]+))?:([^;]+)/g)]
    .filter(([, property]) => property !== 'bg')
    .map(([, property, value]) => `${property ?? 'color'}:${value}`)
    .join(';');
}

function findMath(node) {
  if (node.tagName === 'math') return node;
  for (const child of node.children ?? []) {
    const found = findMath(child);
    if (found) return found;
  }
  return undefined;
}

function emailBody(post) {
  const tree = fromHtmlIsomorphic(post.html, { fragment: true });
  let hasMath = false;

  visitParents(tree, 'element', (node, ancestors) => {
    const siblings = ancestors.at(-1).children;
    const index = siblings.indexOf(node);
    const properties = node.properties ?? {};

    if (node.tagName === 'mjx-container') {
      // Keep MathJax's MathML copy; the SVG it draws with is stripped by Gmail.
      hasMath = true;
      const math = findMath(node);
      siblings.splice(index, 1, ...(math ? [math] : []));
      return [SKIP, index + (math ? 1 : 0)];
    }
    // The return arrows only work with in-page anchors, which mail clients drop.
    if (['script', 'style'].includes(node.tagName) || 'dataFootnoteBackref' in properties) {
      siblings.splice(index, 1);
      return [SKIP, index];
    }
    if ('dataFootnotes' in properties) {
      node.children.unshift({ type: 'element', tagName: 'hr', properties: {}, children: [] });
    }

    const kept = Object.fromEntries(Object.entries(properties).filter(([key]) => KEEP.has(key)));
    // Resolved against the post, so `#fn-1` becomes a link to the web version.
    if (kept.href) kept.href = new URL(kept.href, post.url).href;
    if (kept.src) kept.src = new URL(kept.src, post.url).href;
    if (node.tagName === 'img' && kept.width) {
      kept.width = Math.min(Number(kept.width), MAX_IMAGE_WIDTH);
    }

    const inPre = ancestors.some((ancestor) => ancestor.tagName === 'pre');
    const style =
      node.tagName === 'span' && inPre
        ? shikiLight(String(properties.style ?? ''))
        : STYLES[node.tagName];
    if (style) kept.style = style;
    node.properties = kept;
    return undefined;
  });

  return { html: toHtml(tree), hasMath };
}

const escapeHtml = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Listmonk runs every field through Go templates; make a literal `{{` survive. */
const escapeTemplate = (text) => text.replaceAll('{{', '{{ "{{" }}');

function buildEmail(post) {
  const { html, hasMath } = emailBody(post);
  const body = escapeTemplate(`<div>
<h1 style="margin-bottom:0.5em"><a href="${post.url}" style="color:#ba0020;text-decoration:none">${escapeHtml(post.title)}</a></h1>
${post.description ? `<p style="color:#3e4145">${escapeHtml(post.description)}</p>` : ''}
<p style="font-style:italic;color:#5f6368">For the best reading experience, <a href="${post.url}" style="color:#ba0020">read this post in its original format on the web</a>.</p>
<hr style="${STYLES.hr}">
${html}
</div>`);

  const warnings = [];
  const bytes = Buffer.byteLength(body);
  if (bytes > GMAIL_CLIP_BYTES) {
    warnings.push(`The email is ${Math.round(bytes / 1000)} kB; Gmail clips messages over ~102 kB.`);
  }
  if (hasMath) {
    warnings.push('The post has math, which many mail clients (Gmail included) show as flat text.');
  }

  return {
    subject: escapeTemplate(post.title),
    body,
    altbody: `${escapeTemplate(`${post.title}\n\n${post.description}\n\nRead the post: ${post.url}`)}\n\nUnsubscribe: {{ UnsubscribeURL }}\n`,
    warnings,
  };
}

/* ---------- Listmonk ----------------------------------------------------- */

function listmonkClient() {
  const names = ['LISTMONK_URL', 'LISTMONK_API_USER', 'LISTMONK_API_PASSWORD'];
  const missing = names.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(`Missing ${missing.join(', ')}. Copy .env.example to .env and fill it in.`);
  }
  const [url, user, password] = names.map((name) => process.env[name]);
  const authorization = `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;

  return async (method, path, payload) => {
    const response = await fetch(`${url.replace(/\/+$/, '')}/api${path}`, {
      method,
      headers: { Authorization: authorization, 'Content-Type': 'application/json' },
      body: payload && JSON.stringify(payload),
    });
    const text = await response.text();
    if (!response.ok) {
      throw new Error(`Listmonk ${method} ${path} returned ${response.status}: ${text.slice(0, 500)}`);
    }
    return JSON.parse(text).data;
  };
}

/** Campaigns for this post, matched on subject (which also finds the old Action's). */
async function findCampaigns(api, subject) {
  const { results, total = 0 } = await api('GET', '/campaigns?per_page=all&no_body=true');
  if (results.length < total) {
    throw new Error(`Listmonk returned ${results.length} of ${total} campaigns; cannot rule out a resend.`);
  }
  const matches = results.filter((campaign) => campaign.subject === subject);
  return {
    draft: matches.find((campaign) => campaign.status === 'draft'),
    sent: matches.filter((campaign) => !['draft', 'cancelled'].includes(campaign.status)),
  };
}

async function describeList(api, id) {
  try {
    const list = await api('GET', `/lists/${id}`);
    return `${list.name} (#${id}, ${list.subscriber_count} subscribers)`;
  } catch {
    // The API user may be allowed to send to a list without being able to read it.
    return `#${id} (details unavailable)`;
  }
}

function parseSendTime(input) {
  const match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})$/.exec(input);
  const date = new Date(match ? `${match[1]}T${match[2]}:00` : Number.NaN);
  if (Number.isNaN(date.valueOf())) {
    throw new Error(`Cannot read the send time "${input}". Use "YYYY-MM-DD HH:MM".`);
  }
  if (date <= new Date()) throw new Error(`The send time ${input} is in the past.`);
  return date;
}

function parseListIds(input) {
  const ids = (input ?? '').split(',').map((id) => Number(id.trim()));
  if (!ids.every((id) => Number.isInteger(id) && id > 0)) {
    throw new Error('Set LISTMONK_DEFAULT_LIST_ID in .env (or pass LISTS=) to numeric list IDs.');
  }
  return ids;
}

async function confirmSend() {
  if (!process.stdin.isTTY) throw new Error('Sending needs a terminal to confirm in.');
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await prompt.question('\nType "send" to confirm: ');
  prompt.close();
  return answer.trim().toLowerCase() === 'send';
}

/* ---------- main --------------------------------------------------------- */

async function main() {
  const { values: options, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      preview: { type: 'boolean' },
      test: { type: 'string' },
      at: { type: 'string' },
      lists: { type: 'string' },
      force: { type: 'boolean' },
    },
  });
  const [slug] = positionals;
  if (!slug || positionals.length > 1) throw new Error('Expected exactly one post slug.');

  const post = await fetchPost(slug);
  const { warnings, ...email } = buildEmail(post);
  for (const warning of warnings) console.warn(`Warning: ${warning}`);

  if (options.preview) {
    const path = join(tmpdir(), `newsletter-${slug}.html`);
    await writeFile(path, `<!doctype html><meta charset="utf-8">${email.body}`);
    console.log(`Wrote ${path}\n(without the Listmonk template that wraps it)`);
    return;
  }

  const envFile = join(root, '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const api = listmonkClient();
  const lists = parseListIds(options.lists ?? process.env.LISTMONK_DEFAULT_LIST_ID);
  const sendAt = options.at ? parseSendTime(options.at) : null;

  const { draft, sent } = await findCampaigns(api, email.subject);
  const campaign = {
    ...email,
    name: `${post.title} - ${new Date().toLocaleDateString('en-CA')}`,
    lists,
    type: 'regular',
    content_type: 'html',
    messenger: 'email',
    send_at: sendAt?.toISOString() ?? null,
  };
  const save = () =>
    draft ? api('PUT', `/campaigns/${draft.id}`, campaign) : api('POST', '/campaigns', campaign);

  if (options.test) {
    const subscribers = options.test.split(',').map((address) => address.trim());
    const { id } = await save();
    await api('POST', `/campaigns/${id}/test`, { ...campaign, subscribers });
    console.log(`Sent a test of "${post.title}" to ${subscribers.join(', ')}.`);
    console.log(`Campaign ${id} is saved as a draft; nothing has gone to the list.`);
    return;
  }

  if (sent.length > 0 && !options.force) {
    const previous = sent.map(({ id, status }) => `#${id} (${status})`).join(', ');
    throw new Error(`This post already has a campaign: ${previous}. Pass FORCE=1 to send it again.`);
  }

  console.log(`\nPost:  ${post.title}\n       ${post.url}`);
  for (const id of lists) console.log(`List:  ${await describeList(api, id)}`);
  console.log(
    `When:  ${sendAt ? sendAt.toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'long' }) : 'now'}`,
  );
  if (draft) console.log(`Draft: #${draft.id} will be overwritten with the current post and sent`);
  if (!(await confirmSend())) {
    console.log('Not sent.');
    return;
  }

  const { id } = await save();
  await api('PUT', `/campaigns/${id}/status`, { status: sendAt ? 'scheduled' : 'running' });
  console.log(`Campaign ${id} ${sendAt ? 'is scheduled' : 'is sending'}.`);
}

main().catch((error) => {
  console.error(`send-newsletter failed: ${error.message}`);
  process.exitCode = 1;
});
