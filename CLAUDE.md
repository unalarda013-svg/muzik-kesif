# Müzik Keşif — proje talimatları

## Proje
Spotify dinleme geçmişine bakıp yeni müzik öneren, sunucusuz tek sayfalık web uygulaması.
- `index.html`, `app.js`, `style.css` — derleme adımı ve bağımlılık yok.
- Spotify: giriş (PKCE), dinleme geçmişi, şarkı arama, çalma listesi kaydetme.
- Last.fm: benzer sanatçı / tür verisi (Spotify'ın recommendations ve related-artists uçları yeni uygulamalara kapalı).
- Yerelde çalıştırma: `python3 -m http.server 8888 --bind 127.0.0.1` → `http://127.0.0.1:8888/`
  (Spotify `localhost` kabul etmiyor, redirect URI `127.0.0.1` olmalı).

## İletişim
- Kullanıcıyla Türkçe, sade ve teknik olmayan bir dille konuş.

## Beceriler (.claude/skills)
obra/superpowers becerileri yüklü. İş türüne göre şunları kullan:
- Yeni özellik / büyük değişiklik: `brainstorming` → `writing-plans` → `executing-plans` veya `subagent-driven-development`
- Hata ayıklama: `systematic-debugging`
- Test önce: `test-driven-development`
- İş bitmeden önce: `verification-before-completion`
- Kod incelemesi: `requesting-code-review`, gelen yorumlar için `receiving-code-review`
- Arayüz tasarımı: yeni ekran için `frontend-design`; var olan arayüzü eleştirme / iyileştirme için `impeccable` (ör. `/impeccable critique`, `/impeccable polish`)
- Uygulamayı tarayıcıda test etme: `webapp-testing`
- Kısa, eyleme dönük cevap modu: kullanıcı `/i-have-adhd` yazınca açılır, "normal mode" deyince kapanır
Küçük, tek adımlı işlerde süreç becerilerini zorla çalıştırma; aşağıdaki "Tradeoff" notu geçerli.

Kaynaklar: obra/superpowers (MIT), anthropics/skills — frontend-design, webapp-testing (Apache 2.0),
pbakaus/impeccable (Apache 2.0; ajanları `.claude/agents/` içinde), ayghri/i-have-adhd (MIT). Lisanslar `.claude/lisanslar/` içinde.

---

<!-- Kaynak: github.com/multica-ai/andrej-karpathy-skills (CLAUDE.md), değiştirilmeden alındı -->

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.
