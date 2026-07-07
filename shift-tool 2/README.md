# シフト作成ツール

あ・い・う・え・お 5院 / 職員14名のシフトを自動生成するツール。
入力内容と生成済みシフトはブラウザ(localStorage)に自動保存されます。

## デプロイ方法(いずれか1つ)

### A. Vercel(推奨・無料)
1. このフォルダをGitHubリポジトリにpush
2. https://vercel.com にGitHubでログイン → Add New Project → リポジトリを選択
3. Framework Preset: Vite が自動検出されるのでそのまま Deploy
4. 発行されたURLをスタッフに共有

以後、GitHubにpushするたび自動で再デプロイされます。

### B. Netlify Drop(最速・アカウント登録のみ)
1. ローカルで `npm install && npm run build`(dist/ が生成される)
   ※同梱の dist/ をそのまま使ってもOK
2. https://app.netlify.com/drop に dist フォルダをドラッグ&ドロップ
3. 発行されたURLを共有

### C. GitHub Pages
1. vite.config.js の base を "/リポジトリ名/" に変更して build
2. dist/ を gh-pages ブランチへpush(`npx gh-pages -d dist` が簡単)

## URLの保護(任意)

シフトには勤務情報が含まれるため、外部に知られたくない場合:
- Vercel: Settings → Deployment Protection(有料) または Cloudflare Access
- Netlify: Site settings → Visitor access → Password protection(有料プラン)
- 無料で済ませるなら「推測されにくいURL + スタッフのみに共有」でも実用上は可

## ローカル開発

```bash
npm install
npm run dev   # http://localhost:5173
```

## 注意事項

- 自動保存はブラウザ単位です。別のPC・スマホには引き継がれません
  (共有が必要になったらSupabase連携などに拡張可能)
- 「初期化」ボタンで保存データを全消去できます
- CSV書き出しはExcel/Numbersでそのまま開けます(BOM付きUTF-8)
