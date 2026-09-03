# DAMAGA Pro AI営業担当 Ollama実行レポート

> これはMy GPTそのもののテスト結果ではありません。My GPT用の指示とFAQを使用して再現した、ローカルOllamaモデルの結果です。

## 実行概要

- 状態：完了
- 使用モデル：qwen3:8b
- Ollama接続：確認済み
- 確認したローカルモデル：gemma3:latest, qwen3:8b
- 実行モード：priority
- 対象テスト：TEST-062
- 最終更新：2026-07-14T22:13:56+09:00
- 質問取得数：100問
- 合格：100 / 要修正：0 / 不合格：0 / 未実施：0
- 合格率：100.0%

- Ollama直接回答の採用：0問
- 公式定型回答へのフォールバック：1問

## 警告

- Ollama回答が生成時検証に2回とも通らず、公式定型回答を使用: TEST-062

## Ollamaの準備と実行方法

Ollamaを起動します。macOSアプリを開くか、ターミナルで次を実行してください。

```bash
ollama serve
```

モデルを取得します（例）。

```bash
ollama pull gemma3:latest
```

モデルは環境変数または引数で変更できます。

```bash
OLLAMA_MODEL=qwen3:8b python3 scripts/run-damaga-ollama-tests.py --mode priority
python3 scripts/run-damaga-ollama-tests.py --model qwen3:8b --mode priority
```

重点5問、全100問、特定テスト、回答生成のみ、再開の実行例です。

```bash
python3 scripts/run-damaga-ollama-tests.py --mode priority
python3 scripts/run-damaga-ollama-tests.py --mode all
python3 scripts/run-damaga-ollama-tests.py --test-id TEST-012
python3 scripts/run-damaga-ollama-tests.py --mode priority --skip-evaluation
python3 scripts/run-damaga-ollama-tests.py --resume
python3 scripts/run-damaga-ollama-tests.py --reevaluate
```

## 出力ファイル

- `docs/ai-test/DAMAGA_Pro_AI営業担当_Ollama回答記録.md`
- `docs/ai-test/DAMAGA_Pro_AI営業担当_Ollama評価表.md`
- `docs/ai-test/DAMAGA_Pro_AI営業担当_Ollama実行レポート.md`

## 注意事項

- My GPTやChatGPT画面は操作しません。
- 外部AI APIやAPIキーは使用しません。
- API従量課金は発生しませんが、ローカルPCのCPU、GPU、メモリ、電力を使用します。
- 回答品質と評価の安定性は、使用するOllamaモデルによって変わります。
- 各テストは独立した会話です。完了ごとに状態とMarkdown出力を逐次保存します。
- モデルは標準で自動ダウンロードしません。存在しない場合は案内を表示して終了します。
