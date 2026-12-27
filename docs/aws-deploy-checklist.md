# UnitProof — AWS 배포 체크리스트 (환경 점검 + 배포 경로 A/B)

> 점검 시각: **2026-12-27 10:54 KST** · 점검 방식: **읽기 전용** (설치·다운로드·로그인·배포·게시 없음)
> 대상 저장소: `projects/unitproof` → 원격 `https://github.com/seongmoon1218/unitproof` (public, default branch `main`)
> 제출 마감: **2027-01-16 16:59 KST** (AWS Amplify Your Ideas)

---

## 1. 환경 점검 결과 (실측)

| 항목 | 명령 | 실제 결과 | 판정 |
|---|---|---|---|
| OS / 커널 | `uname -a` | `Linux workspace 6.12.123-guest-1.2 … x86_64 GNU/Linux` | Linux x86_64 |
| glibc | `ldd --version` | `ldd (Debian GLIBC 2.41-12+deb13u6) 2.41` (Debian 13 기반) | ✅ AWS CLI v2 Linux x86_64 설치본 요구(glibc ≥ 2.17) 충족 |
| **aws CLI** | `command -v aws` / `aws --version` / `find … -name aws` | **없음** (`aws: not found`). Python `awscli` 모듈도 미설치 | ❌ **미설치** — 경로 B(CLI) 차단 |
| AWS 자격증명 | `ls ~/.aws`, `env \| grep ^AWS_` | `~/.aws` 없음, `AWS_*` 환경변수 없음, `aws login` 세션 없음 | ❌ AWS 계정 로그인 필요 — **사용자 작업** |
| node | `command -v node`, `node --version` | 기본 PATH(`/opt/pickle-cli:/usr/local/bin:/usr/bin:/bin`)에는 **없음**. `/workspace/tools/node/bin/node` = **v22.12.0** | ✅ 존재하나 PATH 추가 필요: `source /workspace/tools/node-env.sh` |
| npm | `npm --version` (PATH 추가 후) | **10.9.0** (`/workspace/tools/node/bin/npm`) | ✅ |
| git | `git --version` | **2.47.3** (`/usr/bin/git`) | ✅ |
| gh CLI | `gh auth status` | `/usr/local/bin/gh` 있음. 단, 이 샌드박스의 `GH_TOKEN`은 무효 | ⚠ 배포와 무관 (Amplify Console의 GitHub 연결은 브라우저에서 사용자가 수행) |
| python3 / curl | `python3 --version`, `curl --version` | Python 3.12.16, curl 8.14.1 (PyYAML 6.0.3 있음) | ✅ (샘플 재생성·YAML 검사용) |
| 리소스 | `nproc`, `df -h /workspace` | 4 vCPU, 여유 디스크 251 GB | ✅ |
| Playwright | `ls ~/.cache/ms-playwright` | `chromium_headless_shell-1260` 있음 | ✅ (스크린샷 재촬영용, 배포와 무관) |

### 1.1 저장소 상태

| 항목 | 결과 |
|---|---|
| 로컬 브랜치 / HEAD | `main` @ `cee73d4` "Initial commit: UnitProof — deterministic unit & dimension checker for .xlsx calculation sheets" (2026-12-27 03:53 KST), 작업 트리 **clean** |
| 원격 | `origin` = `https://github.com/seongmoon1218/unitproof.git` |
| 원격 `main` | `10a6831` (public 저장소, 2026-12-27 10:21 KST push) — 로컬 HEAD와 커밋 해시가 다름(같은 커밋 메시지의 재생성 커밋으로 보임). **Amplify는 원격 `main`을 빌드**하므로 배포 전 `git fetch origin && git diff --stat main origin/main` 확인 권장 |
| `amplify.yml` | 있음 — `npm ci` → `npm run test` → `npm run build` → `artifacts.baseDirectory: out`, `customHeaders`(JSON CORS, xlsx 캐시) |
| `out/` 정적 익스포트 | 있음 — 2.1 MB, 2026-12-27 03:53 빌드, `out/index.html` title `UnitProof — Catch unit errors before the reviewer does` |
| `package.json` engines | `node: ">=22.12"` (Next.js 16.5.3, React 19.3.1, vitest 5.1.2) |

### 1.2 테스트 검증 (실행)

```
$ PATH=/workspace/tools/node/bin:$PATH node node_modules/vitest/vitest.mjs run
 ✓ tests/units.test.ts   (45 tests)
 ✓ tests/checks.test.ts  (30 tests)
 ✓ tests/samples.test.ts (13 tests)
 ✓ tests/report.test.ts  (11 tests)
 Test Files  4 passed (4)
      Tests  99 passed (99)
   Duration  2.64s
```

→ **99/99 통과** (node v22.12.0, 2026-12-27 10:54 KST). 아티클·대본의 "99/99" 수치는 이 실행으로 확인됨.

---

## 2. 결론: 지금 실행 가능한 배포 경로

| 경로 | 내용 | 지금 가능? | 막는 것 |
|---|---|---|---|
| **A. AWS Amplify Hosting Console + GitHub 연결** (권장) | 콘솔에서 GitHub 저장소 `seongmoon1218/unitproof` / 브랜치 `main` 연결 → `amplify.yml`로 정적 빌드 → `out/` 배포 | ⚠ **브라우저에서 사용자 AWS 로그인만 하면 됨** (샌드박스의 CLI 설치는 불필요) | 사용자의 AWS 콘솔 로그인·승인 (사용자 작업) |
| **B. AWS CLI v2 + Agent Toolkit (`aws amplifygen3`, Gen 3 full-stack)** | `aws login` → `aws agent-toolkit add-skill --skill-name aws-amplify` → `aws amplifygen3 local init --type fullstack` → `deploy` | ❌ **현재 불가** | `aws` CLI 미설치, AWS 자격증명 없음(사용자 로그인 필요). glibc 2.41이라 설치 자체는 호환 |

> **권장: 경로 A 먼저.** 정적 사이트 하나만 배포하면 되고(`out/` CDN 제공, 서버 런타임 없음), Amplify Basic **$0/month** 구조가 그대로 성립한다. 경로 B는 저장된 리뷰를 PostgreSQL 17 + RLS로 옮기는 로드맵(`migrations/0001_init.sql`)을 실행할 때만 필요하며, `docs/agent-toolkit-proof.txt`의 명령들은 **아직 실행되지 않음(STATUS: PENDING)** — 아티클에는 `[PLACEHOLDER]`로 남겨 두었다.

---

## 3. 경로 A 체크리스트 — Amplify Hosting Console + GitHub (권장)

### 3.1 사전 조건
- [ ] GitHub `seongmoon1218/unitproof`가 **public**이고 `main`에 최신 커밋이 push되어 있음 (확인됨: public, `main` @ `10a6831`)
- [ ] 로컬(또는 다른 작업 환경)에서 `git fetch origin && git diff --stat main origin/main` — 원격이 더 최신이면 로컬을 맞추거나, 원격에 이 문서들이 push됐는지 확인
- [ ] **사용자**: 브라우저에서 AWS Management Console에 로그인 (AWS 계정 — 샌드박스에서는 불가)
- [ ] 로컬 빌드 산출물 최신 여부(선택): `source /workspace/tools/node-env.sh && npm run test && npm run build` (샌드박스에서 `out/` 재생성 가능)

### 3.2 콘솔 단계
- [ ] AWS Console → **Amplify** → **Create new app** (또는 **Deploy an app**)
- [ ] Git provider: **GitHub** 선택 → GitHub 권한 승인(AWS Amplify GitHub App) → 저장소 **`seongmoon1218/unitproof`**, 브랜치 **`main`** 선택
- [ ] Build settings: 저장소 루트의 **`amplify.yml` 자동 감지** 확인 (`amplify.yml`이 있으면 콘솔 설정보다 우선)
  - preBuild: `nvm use 22 || true`, `node --version`, `npm ci`
  - build: `npm run test`, `npm run build`
  - artifacts: `baseDirectory: out`, `files: ['**/*']`
  - customHeaders: `**/*.json` → `Access-Control-Allow-Origin: *`, `Cache-Control: public, max-age=300`; `**/*.xlsx` → `Cache-Control: public, max-age=3600`
- [ ] **앱 유형 주의:** Next.js로 자동 감지되어 `WEB_COMPUTE`(SSR)로 잡히지 않도록, `amplify.yml`이 `out/`을 artifact로 지정하는지 확인(정적 호스팅이면 SSR 컴퓨트·비용 없음). 콘솔에 플랫폼 선택이 있으면 **Static / Amplify Hosting(SSR 아님)** 쪽으로 둔다
- [ ] **Node 버전:** 빌드 로그의 `node --version`이 **v22.12 이상**인지 확인. `nvm use 22 || true`가 실패해 기본 노드로 떨어지면 Next 16/vitest가 실패할 수 있음 → 그 경우 저장소 루트에 `.nvmrc`(`22.12.0`)를 추가하고 `|| true`를 제거
- [ ] **Save and deploy** → 빌드 완료 대기 (예상: `npm ci` 30–90 s + `vitest` ~3 s + `next build` ~5–20 s)

### 3.3 배포 직후 검증 (라이브 URL `https://main.<app-id>.amplifyapp.com/` — 또는 `*.amplify.app`)
- [ ] 랜딩 페이지 200, 헤드라인 **"Catch unit errors before the reviewer does."**, 세 배지 표시
- [ ] **"Insulated cup — heat loss" → Review sample →** 클릭 → **35 / 100 · 3 FAIL · 1 WARN · 13 PASS · 17 cells checked**, 플래그 4개(`C7`, `C13`, `C18`, `C20`), `C13` 상세의 **COMPUTED UNIT ×1,000 W**, 제안 수식 **`=C9*C12*C7/(C8/1000)`** 확인 (스크린샷: `docs/screenshots/02-review-insulated-cup.png`)
- [ ] **beam-check** → **65 / 100 · 1 FAIL · 3 WARN · 25 PASS · 29 cells** / **circuit-power** → **25 / 100 · 3 FAIL · 3 WARN · 13 PASS · 19 cells**
- [ ] 정적 자산/헤더 확인:
  ```bash
  curl -sI https://<live-url>/ | head -5                      # 200, text/html
  curl -sI https://<live-url>/agent-manifest.json | grep -i access-control-allow-origin   # *
  curl -sI https://<live-url>/samples/insulated-cup.xlsx | head -3                         # 200
  ```
- [ ] GitHub에 새 push 시 자동 재배포(CI: `npm run test` → `npm run build`) 동작 확인

### 3.4 배포 후 기록·치환
- [ ] 라이브 URL을 아래 표의 `[TBD_AMPLIFY_URL]` 자리에 반영 (아티클 메타데이터 + "Try it", 대본 헤더·S8·YouTube 설명)
- [ ] 대본 S8의 "on AWS Amplify Hosting — Amplify Basic" 문장이 실제 배포 상태와 맞는지 재확인
- [ ] (선택) 판정 기간 중 2~3일 간격으로 라이브 URL을 한 번씩 열어 상태 확인

---

## 4. 경로 B 체크리스트 — AWS CLI v2 + Agent Toolkit (`aws amplifygen3`, Gen 3 full-stack)

> ⚠ **현재 블로커:** `aws` CLI 미설치 + AWS 자격증명 없음. 아래 1~3은 **사용자 작업(설치·로그인)**.
> 이 절차는 아직 한 번도 실행되지 않았고, `docs/agent-toolkit-proof.txt`는 **STATUS: PENDING**이다.
> 아티클의 `[PLACEHOLDER]`는 이 절차를 마친 뒤에만 채운다.

- [ ] (사용자 승인 후) **AWS CLI v2 설치** — Linux x86_64 공식 설치본(`awscli-exe-linux-x86_64.zip`). glibc 2.41이라 호환됨. `pip install awscli`(v1)는 `aws amplifygen3`/`aws login`을 제공하지 않으므로 **v2 필수**
- [ ] `aws --version` → **v2.43.0 이상** 확인 (`docs/agent-toolkit-proof.txt` 기준)
- [ ] `aws login` → 브라우저/디바이스 승인 (사용자) → 세션 확인 `aws sts get-caller-identity`
- [ ] `aws agent-toolkit add-skill --skill-name aws-amplify` → **stdout 전체를 `docs/agent-toolkit-proof.txt` 2)에 붙여넣기**
- [ ] `aws amplifygen3 help` → 도움말 발췌 기록
- [ ] `cd projects/unitproof && aws amplifygen3 local init --type fullstack` → `migrations/0001_init.sql` 적용
- [ ] `aws amplifygen3 deploy` → preview URL 스모크 테스트 → `aws amplifygen3 deploy --env production` → 프로덕션 URL 기록
- [ ] `docs/agent-toolkit-proof.txt`의 5) 증빙 1줄과 아티클 `[PLACEHOLDER]` 문단을 실제 빌드 로그 요약으로 교체
- [ ] Amplify Gen 3 배포 후에도 정적 `out/` 서빙(호스팅) + Postgres 17/RLS(저장 리뷰) 구조가 유지되는지 확인

---

## 5. 치환해야 할 플레이스홀더

| 플레이스홀더 | 위치 | 채우는 시점 |
|---|---|---|
| `[TBD_AMPLIFY_URL]` | `docs/builder-center-article-draft.md` (메타데이터, "Try it") · `docs/demo-video-script-3min.md` (헤더, S1/S3/S8 화면 큐, YouTube 설명) | 경로 A(또는 B) 배포 직후 |
| `[TBD_YOUTUBE_URL]` | `docs/builder-center-article-draft.md` (메타데이터, "Try it") · `docs/demo-video-script-3min.md` (헤더, §7) | 데모 영상 업로드 직후 |
| `[PLACEHOLDER: … aws agent-toolkit add-skill …]` | `docs/builder-center-article-draft.md` "How it runs on AWS Amplify" | 경로 B 실행·증빙 기록 후 |

---

## 6. 리스크 / 참고 메모

1. **원격 `main` ≠ 로컬 HEAD** — Amplify는 GitHub `main`을 빌드한다. 배포 전 원격 내용 확인(위 3.1).
2. **Node 22.12 강제** — `amplify.yml`의 `nvm use 22 || true`는 실패해도 넘어간다. 빌드 로그의 `node --version`을 반드시 확인하고, 필요하면 `.nvmrc` 추가 + `|| true` 제거.
3. **Next.js 자동 감지** — `amplify.yml`이 `artifacts.baseDirectory: out`을 명시하므로 콘솔 기본값(`.next`/WEB_COMPUTE)보다 우선한다. 배포 후 SSR 컴퓨트가 생성되지 않았는지 확인.
4. **비용 $0 구조** — 정적 CDN 파일만 배포(서버 런타임·DB·API 없음), LLM은 방문자 BYOK. 경로 B의 Postgres를 켜면 비용 구조가 달라지므로 Basic/무료 범위를 확인할 것.
5. **비밀정보** — `.gitignore`에 `.env*` 포함, 저장소에 키 없음. `aws login` 세션·토큰은 저장소에 넣지 않는다.
6. **하지 않은 것** — 이 점검에서는 설치·다운로드·로그인·배포·게시를 **전혀** 하지 않았다. `gh auth status`는 샌드박스 토큰 무효로 실패했으나 배포 경로와 무관하다.

---

## 7. 점검 명령 로그 (요약)

```text
$ uname -a                          → Linux workspace 6.12.123-guest-1.2 … x86_64 GNU/Linux
$ ldd --version                     → ldd (Debian GLIBC 2.41-12+deb13u6) 2.41
$ command -v aws                    → (없음)
$ command -v node                   → (없음; /workspace/tools/node/bin/node = v22.12.0)
$ /workspace/tools/node/bin/node --version   → v22.12.0
$ PATH=/workspace/tools/node/bin:$PATH npm --version   → 10.9.0
$ git --version                     → git version 2.47.3
$ git log -1 --oneline              → cee73d4 Initial commit: UnitProof — deterministic unit & dimension checker for .xlsx calculation sheets
$ git ls-remote origin              → 10a6831…  HEAD / refs/heads/main
$ ls ~/.aws; env | grep ^AWS_       → 없음 / 없음
$ python3 -c "import awscli"        → awscli installed: False
$ vitest run (node v22.12.0)        → 99 passed (99), 2.64s
$ du -sh out                        → 2.1M
```
