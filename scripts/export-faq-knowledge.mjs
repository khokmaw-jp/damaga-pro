import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const BASE = 'https://damaga-pro.jp';
const LIST_URL = `${BASE}/faq/`;
const RETRIEVED = new Date().toISOString().slice(0, 10);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs', 'ai-knowledge');
const WAIT_MS = Number(process.env.FAQ_REQUEST_DELAY_MS || 250);
const USER_AGENT = 'DAMAGA-Pro-FAQ-Knowledge-Exporter/1.0 (+https://damaga-pro.jp/)';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const decode = value => value
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
  .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
const text = html => decode(html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '')
  .replace(/<[^>]+>/g, ' ')).replace(/[ \t\r\f\v]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
const matches = (source, regex) => [...source.matchAll(regex)];
const absolute = href => new URL(href, BASE).href;

async function fetchHtml(url) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' }, signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.text();
    } catch (error) {
      lastError = error;
      if (attempt < 3) await sleep(500 * attempt);
    } finally { clearTimeout(timer); }
  }
  throw new Error(`${url}: ${lastError?.message || '取得失敗'}`);
}

function parseList(html) {
  const markerRegex = /<section class="faq-category-section" data-category-section="([^"]+)">/g;
  const markers = matches(html, markerRegex);
  return markers.map((marker, index) => {
      const id = marker[1];
      const start = marker.index + marker[0].length;
      const end = markers[index + 1]?.index ?? html.indexOf('<script', start);
      const section = html.slice(start, end > start ? end : html.length);
      const heading = section.match(/<div class="faq-category-heading">([\s\S]*?)<\/div>\s*<div class="faq-card-grid">/);
      const name = text(heading?.[1].match(/<h2>([\s\S]*?)<\/h2>/)?.[1] || '');
      const description = text(heading?.[1].match(/<\/div><p>([\s\S]*?)<\/p>/)?.[1] || '');
      const items = matches(section, /<article class="faq-card"[\s\S]*?<h3><a href="([^"]+)">([\s\S]*?)<\/a><\/h3>\s*<p>([\s\S]*?)<\/p>([\s\S]*?)<a class="faq-card-link"/g)
        .map(([, href, question, shortAnswer, tail]) => ({
          question: text(question), short_answer: text(shortAnswer), detail_page_url: absolute(href),
          tags: matches(tail, /data-tag="([^"]+)"/g).map(match => decode(match[1]))
        }));
      return { id, name, description, items };
    });
}

function sentences(value) { return value.split(/(?<=[。！？])\s*/).map(s => s.trim()).filter(Boolean); }
function unique(values) { return [...new Set(values.filter(Boolean))]; }
function classify(item) {
  const s = `${item.question} ${item.detailed_answer}`;
  if (/補助金|法律|法令|税務|規制|条例/.test(s)) return 'D';
  if (/見積|施工可否|施工でき|現地調査|工期|価格|費用|どの商品|商品選定|問い合わせ/.test(s)) return 'C';
  if (/数値|温度|電気代|削減|効果|性能|ガラス|施工|保証|耐用|適合|計算|試算/.test(s)) return 'B';
  return 'A';
}
function enrich(item) {
  const all = `${item.short_answer} ${item.detailed_answer}`;
  item.answer_classification = classify(item);
  const cautions = [];
  if (/[0-9０-９]|％|%|温度|削減|効果|電気代|性能/.test(all)) cautions.push('数値や効果を一律に断定せず、原文の前提条件と建物・測定条件による差を伝える');
  if (/施工|ガラス|熱割れ|貼れ|適合/.test(all)) cautions.push('現地調査前に施工可否を断定せず、ガラス種類と施工環境の確認が必要と伝える');
  if (/価格|費用|見積|ROI|投資回収/.test(all)) cautions.push('正式な価格・見積額・投資回収期間をAIが確定せず、代理店による確認を案内する');
  if (/補助金|法律|法令|税務|規制|条例/.test(all)) cautions.push('制度は年度・地域等で変わるため、最新の公的情報を確認するよう案内する');
  if (/9090|7090|5090|商品番号|商品選定/.test(all)) cautions.push('商品番号だけで選定せず、客観的数値の比較に留め、最終提案は代理店の現地確認後とする');
  if (/Captain Damaga Sheet/i.test(all)) cautions.push('個人向け商品の購入・価格・在庫・配送・返品・個人宅施工はDAMAGA Pro AIの対応外とする');
  item.ai_cautions = cautions.length ? cautions : ['公式FAQの範囲を超えて推測せず、個別条件がある場合は代理店へ確認する'];
  item.handoff_conditions = unique([
    /見積|価格|費用/.test(all) ? '正式見積もりを希望する場合' : '',
    /施工|ガラス|現地調査|熱割れ|工期/.test(all) ? '施工可否・ガラス適合・現地条件・工期の判断が必要な場合' : '',
    /商品|9090|7090|5090/.test(all) ? '個別の商品提案・選定を希望する場合' : '',
    item.answer_classification === 'D' ? '最新の制度・法令・地域要件の確認が必要な場合' : ''
  ]);
  const ss = sentences(all);
  item.numeric_facts = unique(ss.filter(s => /[0-9０-９]|％|%|㎡|平方メートル/.test(s)));
  item.measurement_conditions = unique(ss.filter(s => /測定|外気温|室温|方位|季節|地域|空調|日射|前提|条件/.test(s)));
  item.installation_conditions = unique(ss.filter(s => /施工|ガラス|足場|高所|養生|家具|稼働|時間帯|現地/.test(s)));
  return item;
}

function parseDetail(html, item) {
  const main = html.match(/<article class="faq-article-main">([\s\S]*?)<\/article>/)?.[1] || '';
  const sections = matches(main, /<section class="(faq-answer-box|faq-content-section)"[^>]*>([\s\S]*?)<\/section>/g)
    .map(([, cls, body]) => {
      const heading = text(body.match(/<h2[^>]*>([\s\S]*?)<\/h2>/)?.[1] || (cls === 'faq-answer-box' ? '結論' : ''));
      const content = text(body.replace(/<h2[^>]*>[\s\S]*?<\/h2>/, '').replace(/<p class="faq-answer-mark">[\s\S]*?<\/p>/, ''));
      return heading ? `## ${heading}\n\n${content}` : content;
    });
  const caution = html.match(/<aside class="faq-caution">([\s\S]*?)<\/aside>/);
  if (caution) sections.push(`## 注意事項\n\n${text(caution[1])}`);
  item.detailed_answer = sections.join('\n\n');
  item.tags = unique(matches(html.match(/<div class="faq-tags">([\s\S]*?)<\/div>/)?.[1] || '', /#([^<]+)</g).map(m => text(m[1])).concat(item.tags));
  item.related_urls = unique(matches(html.match(/<section class="faq-related">([\s\S]*?)<\/section>/)?.[1] || '', /href="([^"]+)"/g).map(m => absolute(m[1])));
  return enrich(item);
}

function markdown(data) {
  const out = [`# ${data.title}`, '', `- 公式サイト：${BASE}/`, `- FAQ：${LIST_URL}`, `- 取得日：${data.retrieved_at}`, '- 用途：DAMAGA Pro AI 営業担当', '- 情報区分：一般公開情報', '', '## この資料の利用ルール', '', '- この資料はDAMAGA Pro公式サイトの公開情報を整理したものです。', '- 正式な見積もりは代理店が行います。', '- 現地調査前に施工可否を断定してはいけません。', '- 効果や削減金額を保証してはいけません。', '- 数値には測定条件や前提条件があります。', '- 公開されていない代理店価格、仕入価格、掛率は含みません。'];
  for (const category of data.categories) {
    out.push('', `## ${category.name}`, '', category.description);
    for (const item of category.items) {
      out.push('', `### ${item.id} ${item.question}`, '', '**短い回答**', '', item.short_answer, '', '**詳細回答**', '', item.detailed_answer || '詳細ページを取得できませんでした。', '', '**回答区分**', '', `${item.answer_classification}：${{A:'AIだけで回答可能',B:'条件付きで回答可能',C:'代理店確認が必要',D:'専門家または最新情報の確認が必要'}[item.answer_classification]}`, '', '**AI回答時の注意**', '', ...item.ai_cautions.map(x => `- ${x}`), '', '**代理店への引き継ぎ条件**', '', ...(item.handoff_conditions.length ? item.handoff_conditions.map(x => `- ${x}`) : ['- 個別条件の判断や公式FAQの範囲外の相談がある場合']), '', '**タグ**', '', item.tags.join('、') || 'なし', '', '**数値情報**', '', ...(item.numeric_facts.length ? item.numeric_facts.map(x => `- ${x}`) : ['- なし']), '', '**測定条件**', '', ...(item.measurement_conditions.length ? item.measurement_conditions.map(x => `- ${x}`) : ['- 記載なし']), '', '**施工条件**', '', ...(item.installation_conditions.length ? item.installation_conditions.map(x => `- ${x}`) : ['- 記載なし']), '', '**関連FAQ**', '', ...(item.related_faq_ids.length ? item.related_faq_ids.map(x => `- ${x}`) : ['- なし']), '', '**出典**', '', `- FAQ一覧：${item.list_page_url}`, `- 詳細ページ：${item.detail_page_url}`, '', '**取得日**', '', item.retrieved_at);
    }
  }
  return `${out.join('\n')}\n`;
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const listHtml = await fetchHtml(LIST_URL);
  const categories = parseList(listHtml);
  const failures = [];
  let success = 0;
  let counter = 0;
  for (const category of categories) for (const item of category.items) {
    item.id = `FAQ-${String(++counter).padStart(3, '0')}`;
    item.list_page_url = LIST_URL; item.retrieved_at = RETRIEVED;
    try { parseDetail(await fetchHtml(item.detail_page_url), item); success++; }
    catch (error) { failures.push({ url: item.detail_page_url, error: error.message }); item.detailed_answer = ''; enrich(item); }
    await sleep(WAIT_MS);
  }
  const items = categories.flatMap(c => c.items);
  const byUrl = new Map(items.map(i => [i.detail_page_url, i.id]));
  for (const item of items) { item.related_faq_ids = unique(item.related_urls.map(url => byUrl.get(url))); delete item.related_urls; }
  const questions = new Map();
  for (const item of items) questions.set(item.question, (questions.get(item.question) || 0) + 1);
  const duplicateQuestions = [...questions].filter(([, n]) => n > 1);
  const data = { title: 'DAMAGA Pro 公式FAQナレッジ', source_url: LIST_URL, retrieved_at: RETRIEVED, usage: 'DAMAGA Pro AI 営業担当', faq_count: items.length, categories };
  const captainNames = unique(items.flatMap(i => `${i.question} ${i.short_answer} ${i.detailed_answer}`.match(/Captain Damaga Sheet/gi) || []));
  const report = `# DAMAGA Pro FAQ 取得レポート\n\n- 実行日時：${new Date().toISOString()}\n- 対象URL：${LIST_URL}\n- 取得カテゴリー数：${categories.length}\n- 取得FAQ数：${items.length}\n- 詳細ページ取得成功数：${success}\n- 詳細ページ取得失敗数：${failures.length}\n- 重複数：${duplicateQuestions.length}\n\n## 統合したFAQ\n\n${duplicateQuestions.length ? duplicateQuestions.map(([q,n]) => `- ${q}（${n}件）`).join('\n') : '- なし'}\n\n## 取得できなかったURL\n\n${failures.length ? failures.map(f => `- ${f.url} — ${f.error}`).join('\n') : '- なし'}\n\n## 表記揺れ・確認事項\n\n- Captain Damaga Sheetの正式表記：${captainNames[0] || '公開FAQ内に該当表記なし'}\n- 表記揺れ、誤字と思われる箇所、数値や表現の妥当性は原文を変更せず、人による最終確認が必要です。\n- AI回答時の注意、回答区分、引き継ぎ条件は公式本文ではなく、誤回答防止のための運用メタデータです。\n\n## 人による確認が必要な箇所\n\n- 数値情報と、その前提・測定条件の対応\n- 回答区分および代理店への引き継ぎ条件\n- 商品選定・Captain Damaga Sheetに関する運用区分\n\n## 生成ファイル一覧\n\n- docs/ai-knowledge/DAMAGA_Pro_公式FAQ_ナレッジ.md\n- docs/ai-knowledge/DAMAGA_Pro_公式FAQ_ナレッジ.json\n- docs/ai-knowledge/DAMAGA_Pro_FAQ_取得レポート.md\n\n## 再生成コマンド\n\n\`\`\`sh\nnpm run faq:knowledge\n\`\`\`\n`;
  await Promise.all([
    writeFile(path.join(OUT, 'DAMAGA_Pro_公式FAQ_ナレッジ.json'), `${JSON.stringify(data, null, 2)}\n`),
    writeFile(path.join(OUT, 'DAMAGA_Pro_公式FAQ_ナレッジ.md'), markdown(data)),
    writeFile(path.join(OUT, 'DAMAGA_Pro_FAQ_取得レポート.md'), report)
  ]);
  console.log(JSON.stringify({ categories: categories.length, faq: items.length, detail_success: success, detail_failed: failures.length, duplicates: duplicateQuestions.length }, null, 2));
}

main().catch(error => { console.error(error); process.exitCode = 1; });
