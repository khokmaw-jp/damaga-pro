# damaga-pro.jp 閉鎖手順

このリポジトリの Cloudflare Pages 用ビルドは、すべてのURLに対して `410 Gone` を返します。
後継サイトへのリダイレクト、canonical、リンクは設定しません。

## 公開

Cloudflare Pages の本番ブランチへ反映し、ビルドコマンドが `npm run pages:build`、
出力ディレクトリが `public` であることを確認します。

公開後、少なくとも次を確認します。

```text
https://damaga-pro.jp/
https://damaga-pro.jp/robots.txt
https://damaga-pro.jp/sitemap.xml
https://damaga-pro.jp/存在しないURL
https://www.damaga-pro.jp/
```

すべてがリダイレクトせず、HTTPステータス `410` を返せば完了です。

## 管理画面で行うこと

1. Google Search Console の「削除」で、damaga-pro.jp のURLを一時的に非表示にする。
2. Search Console の「アドレス変更」は使用しない。
3. 登録済みサイトマップを削除する。
4. Cloudflare Pages の環境変数・Turnstile・Web Analyticsなど、不要な連携を停止する。
5. DNSのWeb用レコードは410配信中は維持する。MX、SPF、DKIMなどメール用レコードは別途判断する。
6. 410配信を半年から1年程度維持した後、Pagesを停止する。
7. ドメイン登録は第三者取得を防ぐため継続する。
