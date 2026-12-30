# CareHub: শুরু এখান থেকে

**নিয়ম:** ZIP আনজিপ করবে **শুধু জাকারিয়া**। সাগর GitHub থেকে clone করবে।
যে কমান্ড "Terminal-এ লেখো" বলা আছে, সেটা copy করে paste করে Enter দাও।
(Terminal: Windows-এ Start → `PowerShell`; Linux-এ `Terminal`।)

## ধাপ ১: Account খোলা (দুজনেই)
1. **GitHub** (github.com): নিজের নিজের account। Email verify করো।
2. **Render** (render.com): **Sign up with GitHub** দিয়ে। জাকারিয়ার আলাদা, সাগরের আলাদা। এক workspace-এ দুটো service রাখবে না।
3. **Supabase** (supabase.com): **শুধু সাগর**। New project → নাম `carehub` → Region: Singapore → শক্ত database password দিয়ে নিরাপদ জায়গায় লিখে রাখো।
4. **UptimeRobot** (uptimerobot.com): শুধু সাগর।

Password কখনো AI chat-এ বা GitHub-এ দেবে না।

## ধাপ ২: Software install (দুজনেই)
- **Git**: git-scm.com
- **Node.js** (LTS): nodejs.org
- **Docker Desktop**: docker.com (Windows-এ WSL2 চাইলে "Yes"; install-এর পর PC restart)
- **Google Antigravity**: antigravity.google
- Linux হলে **GitHub CLI** (`gh`)-ও install করে Terminal-এ `gh auth login` চালাও।

যাচাই করতে Terminal-এ লেখো: `git --version`, `node -v`, `docker -v`। তিনটাতেই version দেখালে ঠিক আছে।

## ধাপ ৩: Git-এ নিজের পরিচয় (দুজনেই, একবার)
```
git config --global user.name "তোমার নাম"
git config --global user.email "তোমার-GitHub-email"
```

## ধাপ ৪: GitHub-এ ২টা খালি repo
README, .gitignore বা license **কিছুই টিক দেবে না**।
1. **জাকারিয়া:** New repository → `carehub-frontend` → Create। তারপর Settings → Collaborators → সাগরকে যোগ করো।
2. **সাগর:** New repository → `carehub-backend` → Create। তারপর Settings → Collaborators → জাকারিয়াকে যোগ করো।
3. দুজনেই email-এ আসা invite **Accept** করো।

(Backend repo সাগরের নামে রাখা হচ্ছে, যাতে সাগরের Render সেটা সহজে পায় এবং নিজে নিজে deploy হয়।)

## ধাপ ৫: জাকারিয়ার প্রথম push
1. ZIP আনজিপ করো, যেমন `Documents`-এ। যে `CareHub` folder-এর **সরাসরি ভেতরে** `carehub-backend` ও `carehub-frontend` আছে, সেটাই আসল (Windows অনেক সময় বাইরে আরেকটা folder বানায়)। **নাম বদলাবে না।**
2. `CareHub` folder-এ Terminal খোলো (Windows: folder-এ right click → Open in Terminal)।
3. লেখো:
```
node carehub-backend/scripts/setup.mjs zakaria
node carehub-backend/scripts/bootstrap.mjs https://github.com/SAGOR-USERNAME/carehub-backend.git https://github.com/ZAKARIA-USERNAME/carehub-frontend.git
```
`SAGOR-USERNAME` ও `ZAKARIA-USERNAME`-এর জায়গায় আসল username বসাও। Browser-এ GitHub login চাইলে login করো।
4. GitHub-এ দুটো repo refresh করে দেখো ফাইল এসেছে কি না।

## ধাপ ৬: সাগরের clone
সাগর `Documents`-এ `CareHub` নামে **খালি folder** বানিয়ে তার ভেতরে Terminal খুলবে:
```
git clone https://github.com/SAGOR-USERNAME/carehub-backend.git
git clone https://github.com/ZAKARIA-USERNAME/carehub-frontend.git
node carehub-backend/scripts/setup.mjs sagor
```

## ধাপ ৭: প্রথম Antigravity কমান্ড
1. Antigravity → **Open Folder** → `CareHub` (ভেতরের কোনো repo নয়)।
2. লেখো: **`শুরু করো`**
3. সে তোমার role জানবে বা জিজ্ঞেস করবে। যদি কিছু না বুঝে এলোমেলো কাজ শুরু করে, থামিয়ে লেখো: `AGENTS.md পড়ো, তারপর শুরু করো`।

**কে আগে:** জাকারিয়া Phase 0 (ভিত্তি) বানাবে। সাগর ততক্ষণ অপেক্ষা করবে। Phase 0-র PR দুই repo-তে merge হলে সাগর লিখবে `sync করো`, তারপর `শুরু করো`।

## ধাপ ৮: নিজের PC-তে অ্যাপ চালানো (Phase 0 merge হওয়ার পর, দুজনেই)
Docker Desktop চালু রাখো। `CareHub` folder-এ:
```
node carehub-backend/scripts/local.mjs
```
এরপর Antigravity-কে লেখো `অ্যাপ চালাও`। Browser-এ `http://localhost:3000` খুলবে।

Antigravity কোনো command চালানোর অনুমতি চাইলে আগে পড়ো। `delete`, `reset --hard`, `--force` বা `--no-verify` দেখলে **না** বলো।

## আটকে গেলে
| দেখছো | করো |
|---|---|
| `running scripts is disabled` (Windows) | PowerShell-এ `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, তারপর `Y` |
| `node` বা `git` চেনে না | install-এর পর Terminal বন্ধ করে আবার খোলো |
| push-এ `403` বা `Repository not found` | collaborator invite accept হয়েছে কি না, আর সঠিক GitHub account-এ login কি না দেখো |
| `docker` error | Docker Desktop খুলে পুরো চালু হওয়া পর্যন্ত অপেক্ষা করো |
| port `5432` বা `3000` ব্যস্ত | PC-তে আগে থেকে চলা PostgreSQL বা app বন্ধ করো |
| কোটা শেষ | কাজ save থাকলে পরে নতুন chat-এ `শুরু করো` |

## কোটা বাঁচানোর ৪টি নিয়ম
- প্রতি নতুন phase-এ নতুন chat খোলো।
- ছোট কমান্ড দাও; পুরো master plan paste করবে না।
- Error এলে শুধু error-টা দাও।
- একই জিনিস বারবার ভাঙলে থামো, অন্য কাজে যাও।
