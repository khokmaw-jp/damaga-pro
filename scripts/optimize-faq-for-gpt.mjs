import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(ROOT, 'docs', 'ai-knowledge', 'DAMAGA_Pro_公式FAQ_ナレッジ.json');
const OUTPUT = path.join(ROOT, 'docs', 'ai-knowledge', 'DAMAGA_Pro_公式FAQ_ナレッジ_GPT最適化版.md');
const REPORT = path.join(ROOT, 'docs', 'ai-knowledge', 'DAMAGA_Pro_FAQ_GPT最適化レポート.md');

const unique = values => [...new Set(values.filter(Boolean))];
const normalize = value => value.replace(/\s+/g, ' ').trim();

function officialAnswer(item) {
  const blocks = item.detailed_answer.split(/\n(?=## )/).map(block => block.trim()).filter(Boolean);
  const kept = blocks.filter(block => {
    if (!block.startsWith('## 結論')) return true;
    return normalize(block.replace(/^## 結論\s*/, '')) !== normalize(item.short_answer);
  });
  const answer = kept.join('\n\n').replace(/^## /gm, '#### ');
  return answer || item.short_answer;
}

function classification(item) {
  const q = item.question;
  if (/補助金|法律|法令|税務|規制|条例|制度/.test(q)) return 'D';
  if (/見積りには何|どこへ問い合わせ|相談はどこ|施工できますか|施工できる|貼れますか|施工可否|許可は必要|どちら側から|外側から施工|既存フィルムの上|試し貼り/.test(q)) return 'C';
  if (/[0-9０-９]|どのように決ま|どのくらい|何度|何％|率|電気代|削減|温度|施工費|費用|価格|ROI|投資回収|性能|耐用年数|保証|ガラス|効果|軽減|抑制|結露|適合|計算|試算|比較|方角|日射|面積|期間|時期|影響|変わり|向いて|役立|貢献|対策に使え|活用|安全|剥がれ|水泡|曇り/.test(q)) return 'B';
  return 'A';
}

function cautions(item, cls) {
  const q = item.question;
  const answer = officialAnswer(item);
  const out = [];
  if (cls === 'D') out.push('年度・地域・対象区分などで内容が変わるため、利用可能と断定せず、最新の公式情報を確認する。');
  if (/[0-9０-９]|％|%|温度|電気代|削減|性能|効果|ROI|投資回収/.test(`${q} ${answer}`)) out.push('数値や効果は原文の条件に基づく参考情報として扱い、一律の成果を保証しない。');
  if (/施工|ガラス|貼れ|熱割れ|適合/.test(q)) out.push('一般的な説明と個別の施工可否を分け、個別判断はガラス種類や現地条件の確認後とする。');
  if (/価格|費用|見積|ROI|投資回収/.test(q)) out.push('考え方や影響要因は説明できるが、正式金額や回収期間をAIが確定しない。');
  if (/9090|7090|5090|商品番号|どの商品|性能の高い商品/.test(`${q} ${answer}`)) out.push('商品番号だけで選定せず、客観的な数値比較に留め、最終提案は現地確認後とする。');
  if (/Captain Damaga Sheet/i.test(`${q} ${answer}`)) out.push('個人向け商品の購入、価格、在庫、配送、返品、個人宅施工の相談には対応しない。');
  if (!out.length) out.push('公式回答の範囲で一般説明を行い、本文にない情報を推測で補わない。');
  return unique(out);
}

function handoff(item, cls) {
  if (cls === 'D') return ['具体的な制度利用を検討する場合は、最新の公的情報または専門窓口の確認が必要。'];
  const q = item.question;
  const out = [];
  if (/価格|費用|見積|ROI|投資回収/.test(q)) out.push('具体的な正式見積もり、導入費、投資回収試算を希望する場合。');
  if (cls === 'C' || /施工|ガラス|貼れ|熱割れ|適合/.test(q)) out.push('特定の窓について施工可否、ガラス適合、工期、現地条件の判断を希望する場合。');
  if (/商品|9090|7090|5090/.test(q)) out.push('個別の商品選定や施工内容の提案を希望する場合。');
  return unique(out);
}

function numericValues(answer) {
  return unique(answer.match(/(?:約|およそ|目安として)?[0-9０-９][0-9０-９,.]*(?:～|〜|-)?[0-9０-９,.]*(?:％|%|度|℃|円|年|か月|ヶ月|日|時間|分|㎡|平方メートル|倍|枚|階|kW|kWh)?/g) || []);
}

const data = JSON.parse(await readFile(SOURCE, 'utf8'));
const items = data.categories.flatMap(category => category.items.map(item => ({ ...item, category: category.name })));
const counts = { A: 0, B: 0, C: 0, D: 0 };
const output = [
  '# DAMAGA Pro 公式FAQナレッジ（カスタムGPT最適化版）', '',
  `- 公式サイト：https://damaga-pro.jp/`, `- FAQ：${data.source_url}`, `- 取得日：${data.retrieved_at}`,
  '- 用途：DAMAGA Pro AI 営業担当', '- 情報区分：一般公開情報', '- 収録FAQ数：123件', '',
  '## 利用ルール', '',
  '- 公式回答の範囲で回答し、不明な内容を推測で補わない。',
  '- 効果、削減額、温度変化などを保証しない。',
  '- 一般説明では不要な代理店誘導を行わない。具体的な見積もり、施工可否、商品選定、現地調査を希望された場合に限り、記載された条件に従って案内する。',
  '- 回答区分は、A＝一般説明としてAIが回答可能、B＝条件付きでAIが回答可能、C＝見積もり・施工可否・個別判断のため代理店確認、D＝補助金・法律・制度など最新確認が必要。'
];

for (const item of items) {
  const cls = classification(item);
  counts[cls]++;
  const caution = cautions(item, cls);
  const handoffs = handoff(item, cls);
  output.push('', `## ${item.id}`, '', `**カテゴリー**：${item.category}`, '', `**質問**：${item.question}`, '', '**公式回答**', '', officialAnswer(item), '', `**AI回答時の注意（回答区分：${cls}）**`, '', ...caution.map(value => `- ${value}`), '', '**代理店確認が必要な条件**', '', ...(handoffs.length ? handoffs.map(value => `- ${value}`) : ['- なし（公式回答の範囲で一般説明が可能）']), '', `**タグ**：${item.tags.join('、') || 'なし'}`, '', '**出典URL**', '', `- ${item.detail_page_url}`, `- ${item.list_page_url}`);
}

const markdown = `${output.join('\n')}\n`;
await writeFile(OUTPUT, markdown);

const sourceMd = await readFile(path.join(ROOT, 'docs', 'ai-knowledge', 'DAMAGA_Pro_公式FAQ_ナレッジ.md'), 'utf8');
const numeric = items.flatMap(item => numericValues(officialAnswer(item)));
const report = `# DAMAGA Pro FAQ GPT最適化レポート\n\n- 実行日：${new Date().toISOString()}\n- 元データ：docs/ai-knowledge/DAMAGA_Pro_公式FAQ_ナレッジ.json\n- 元Markdown：docs/ai-knowledge/DAMAGA_Pro_公式FAQ_ナレッジ.md\n- 出力：docs/ai-knowledge/DAMAGA_Pro_公式FAQ_ナレッジ_GPT最適化版.md\n- FAQ数：${items.length}\n\n## 実施した変更\n\n- 全123件のFAQ ID、カテゴリー、質問、公式回答、注意事項、確認条件、タグ、出典URLを維持・再構成した。\n- 一覧の短い回答と詳細回答の「結論」が完全一致する場合、その重複部分だけを除去した。\n- 詳細回答内の見出しはFAQ境界と競合しない4階層見出しへ変換した。\n- 測定条件、施工条件、数値情報、関連FAQ、取得日の独立欄を最適化版から除き、指定された項目だけに整理した。公式本文内の条件・数値は削除していない。\n- 回答区分を質問の意図から再判定し、各FAQの「AI回答時の注意」に記録した。\n- 一般回答では代理店誘導を行わず、正式見積もり、個別施工可否、現地判断等を希望する場合だけ確認条件を記載した。\n- 数値抽出の検証は単位のない日本語本文やMarkdown見出しを対象外とし、実際に数字を含む表現だけを検出した。検出数：${numeric.length}。\n\n## 回答区分の件数\n\n- A：${counts.A}\n- B：${counts.B}\n- C：${counts.C}\n- D：${counts.D}\n- 合計：${Object.values(counts).reduce((a,b) => a+b, 0)}\n\n## 検証結果\n\n- 元FAQ数：${(sourceMd.match(/^### FAQ-/gm) || []).length}\n- 最適化版FAQ数：${(markdown.match(/^## FAQ-/gm) || []).length}\n- FAQ ID重複：${items.length - new Set(items.map(item => item.id)).size}\n- 質問重複：${items.length - new Set(items.map(item => item.question)).size}\n- 詳細URL重複：${items.length - new Set(items.map(item => item.detail_page_url)).size}\n- 文字化け置換文字：${(markdown.match(/�/g) || []).length}\n- 「測定条件」独立欄：${(markdown.match(/^\*\*測定条件\*\*/gm) || []).length}\n- 「施工条件」独立欄：${(markdown.match(/^\*\*施工条件\*\*/gm) || []).length}\n\n## 人による確認を推奨する箇所\n\n- 回答区分BとCの境界（一般的な施工説明と、特定窓の施工可否判断）\n- 数値を含む公式回答について、数値と前提条件が同じ回答内で十分に伝わるか\n- 商品選定や制度情報に関する最新の運用方針\n`;
await writeFile(REPORT, report);
console.log(JSON.stringify({ faq: items.length, classifications: counts, output: path.relative(ROOT, OUTPUT), report: path.relative(ROOT, REPORT) }, null, 2));
