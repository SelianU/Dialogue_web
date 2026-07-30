"use client";

import { useMemo, useState } from "react";

const SLOTS = ["Left", "CenterLeft", "CenterRight", "Right"] as const;
type Slot = (typeof SLOTS)[number];

type DialogueLine = {
  id: number;
  type: "dialogue" | "narration";
  speaker: string;
  characterId: string;
  slot: "" | Slot;
  expression: string;
  text: string;
  clear: Slot[];
};

const initialLines: DialogueLine[] = [
  {
    id: 1,
    type: "dialogue",
    speaker: "로페",
    characterId: "rope",
    slot: "Left",
    expression: "default",
    text: "벽에 혈흔이 넓게 퍼져 있어.",
    clear: [],
  },
  {
    id: 2,
    type: "dialogue",
    speaker: "해미",
    characterId: "haemi",
    slot: "Right",
    expression: "default",
    text: "범위가 넓네요.",
    clear: [],
  },
  {
    id: 3,
    type: "narration",
    speaker: "",
    characterId: "",
    slot: "",
    expression: "",
    text: "두 사람은 잠시 주변을 둘러보았다.",
    clear: [],
  },
];

function emptyLine(id: number, type: DialogueLine["type"]): DialogueLine {
  return {
    id,
    type,
    speaker: "",
    characterId: "",
    slot: "",
    expression: "",
    text: "",
    clear: [],
  };
}

function slugify(value: string, fallback: string) {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return slug || fallback;
}

export default function Home() {
  const [conversationId, setConversationId] = useState("stage1_obj_bloodstain");
  const [lines, setLines] = useState<DialogueLine[]>(initialLines);
  const [pasteText, setPasteText] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const [copied, setCopied] = useState(false);
  const [nextId, setNextId] = useState(4);

  const output = useMemo(() => {
    const cleanLines = lines.map((line) => {
      const result: Record<string, string | Slot[]> = {};
      if (line.type === "dialogue") {
        if (line.speaker.trim()) result.speaker = line.speaker.trim();
        if (line.characterId.trim()) result.characterId = line.characterId.trim();
        if (line.slot) result.slot = line.slot;
        if (line.expression.trim()) result.expression = line.expression.trim();
      }
      result.text = line.text;
      if (line.clear.length) result.clear = line.clear;
      return result;
    });

    return { conversationId: conversationId.trim(), lines: cleanLines };
  }, [conversationId, lines]);

  const json = JSON.stringify(output, null, 2);
  const isValid = Boolean(conversationId.trim()) && lines.length > 0 && lines.every((line) => line.text.trim());

  function updateLine(id: number, patch: Partial<DialogueLine>) {
    setLines((current) => current.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  }

  function addLine(type: DialogueLine["type"] = "dialogue") {
    setLines((current) => [...current, emptyLine(nextId, type)]);
    setNextId((value) => value + 1);
    window.setTimeout(() => document.getElementById(`line-${nextId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  }

  function duplicateLine(line: DialogueLine) {
    const copy = { ...line, id: nextId, clear: [...line.clear] };
    setLines((current) => {
      const index = current.findIndex((item) => item.id === line.id);
      return [...current.slice(0, index + 1), copy, ...current.slice(index + 1)];
    });
    setNextId((value) => value + 1);
  }

  function moveLine(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= lines.length) return;
    const reordered = [...lines];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    setLines(reordered);
  }

  function toggleClear(id: number, slot: Slot) {
    const line = lines.find((item) => item.id === id);
    if (!line) return;
    const clear = line.clear.includes(slot) ? line.clear.filter((item) => item !== slot) : [...line.clear, slot];
    updateLine(id, { clear });
  }

  function convertPaste() {
    const rows = pasteText.split(/\r?\n/).map((row) => row.trim()).filter(Boolean);
    if (!rows.length) return;
    const seen = new Map<string, { characterId: string; slot: Slot }>();
    let generatedId = nextId;
    const converted = rows.map((row): DialogueLine => {
      const match = row.match(/^([^:：]{1,24})\s*[:：]\s*(.+)$/);
      if (!match) return { ...emptyLine(generatedId++, "narration"), text: row };
      const speaker = match[1].trim();
      let character = seen.get(speaker);
      const firstAppearance = !character;
      if (!character) {
        const index = seen.size;
        character = {
          characterId: slugify(speaker, `character_${index + 1}`),
          slot: SLOTS[Math.min(index, SLOTS.length - 1)],
        };
        seen.set(speaker, character);
      }
      return {
        ...emptyLine(generatedId++, "dialogue"),
        speaker,
        characterId: character.characterId,
        slot: firstAppearance ? character.slot : "",
        expression: firstAppearance ? "default" : "",
        text: match[2].trim(),
      };
    });
    setLines(converted);
    setNextId(generatedId);
    setShowPaste(false);
    setPasteText("");
  }

  async function copyJson() {
    await navigator.clipboard.writeText(json);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  function downloadJson() {
    if (!isValid) return;
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${slugify(conversationId, "conversation")}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main>
      <header className="topbar">
        <a className="brand" href="#top" aria-label="대화 공방 홈">
          <span className="brand-mark">D</span>
          <span>대화 공방 <small>DIALOGUE FOUNDRY</small></span>
        </a>
        <nav aria-label="페이지 메뉴">
          <a href="#editor">에디터</a>
          <a href="#guide">작성 규칙</a>
          <span className="save-state"><i /> 브라우저에서 바로 생성</span>
        </nav>
      </header>

      <section className="hero" id="top">
        <div className="eyebrow"><span>01</span> 대본에서 게임 데이터까지</div>
        <h1>대화는 자연스럽게.<br /><em>JSON은 정확하게.</em></h1>
        <p>복잡한 문법은 잊고 장면에 집중하세요. 대사를 쓰는 순간, 게임에서 바로 사용할 수 있는 대화 JSON이 완성됩니다.</p>
        <div className="hero-meta">
          <span><b>{lines.length}</b> 현재 대사 줄</span>
          <span><b>4</b> 초상화 슬롯</span>
          <span><b>실시간</b> 자동 변환</span>
        </div>
      </section>

      <section className="workspace" id="editor">
        <div className="editor-panel">
          <div className="section-heading">
            <div><span className="section-number">01</span><h2>장면 정보</h2></div>
            <button className="text-button" onClick={() => setShowPaste((value) => !value)}>＋ 대본 빠르게 붙여넣기</button>
          </div>

          {showPaste && (
            <div className="paste-box">
              <div>
                <label htmlFor="paste-script">대본 붙여넣기</label>
                <p>‘화자: 대사’는 대화로, 그 외 문장은 내레이션으로 인식합니다.</p>
              </div>
              <textarea id="paste-script" value={pasteText} onChange={(event) => setPasteText(event.target.value)} placeholder={"로페: 문이 잠겨 있어.\n해미: 다른 입구를 찾아볼까요?\n복도 끝에서 금속음이 울린다."} />
              <div className="paste-actions"><button onClick={() => setShowPaste(false)}>취소</button><button className="primary-small" onClick={convertPaste}>대사로 변환</button></div>
            </div>
          )}

          <label className="field-label" htmlFor="conversation-id">CONVERSATION ID <span>필수</span></label>
          <div className="id-input-wrap">
            <input id="conversation-id" value={conversationId} onChange={(event) => setConversationId(event.target.value)} placeholder="stage1_scene1_intro" />
            <span>.json</span>
          </div>
          {!conversationId.trim() && <p className="field-error">장면 ID를 입력해 주세요.</p>}

          <div className="section-heading lines-heading">
            <div><span className="section-number">02</span><h2>대화 흐름</h2><span className="count-badge">{lines.length}줄</span></div>
            <p>입력 내용은 오른쪽에서 바로 확인할 수 있어요.</p>
          </div>

          <div className="line-list">
            {lines.map((line, index) => (
              <article className={`line-card ${line.type}`} id={`line-${line.id}`} key={line.id}>
                <div className="line-rail"><span>{String(index + 1).padStart(2, "0")}</span></div>
                <div className="line-content">
                  <div className="line-toolbar">
                    <div className="type-toggle" aria-label="대사 유형">
                      <button className={line.type === "dialogue" ? "active" : ""} onClick={() => updateLine(line.id, { type: "dialogue" })}>대화</button>
                      <button className={line.type === "narration" ? "active" : ""} onClick={() => updateLine(line.id, { type: "narration", speaker: "", characterId: "", slot: "", expression: "" })}>내레이션</button>
                    </div>
                    <div className="line-actions">
                      <button onClick={() => moveLine(index, -1)} disabled={index === 0} aria-label="위로 이동">↑</button>
                      <button onClick={() => moveLine(index, 1)} disabled={index === lines.length - 1} aria-label="아래로 이동">↓</button>
                      <button onClick={() => duplicateLine(line)} aria-label="복제">⧉</button>
                      <button className="delete" onClick={() => setLines((current) => current.filter((item) => item.id !== line.id))} aria-label="삭제">×</button>
                    </div>
                  </div>

                  {line.type === "dialogue" && (
                    <div className="character-grid">
                      <label>화자 이름<input value={line.speaker} onChange={(event) => updateLine(line.id, { speaker: event.target.value })} placeholder="예: 해미" /></label>
                      <label>CHARACTER ID<input value={line.characterId} onChange={(event) => updateLine(line.id, { characterId: event.target.value })} placeholder="예: haemi" /></label>
                      <label>초상화 위치<select value={line.slot} onChange={(event) => updateLine(line.id, { slot: event.target.value as "" | Slot })}><option value="">이전 위치 유지</option>{SLOTS.map((slot) => <option key={slot}>{slot}</option>)}</select></label>
                      <label>표정 키<input value={line.expression} onChange={(event) => updateLine(line.id, { expression: event.target.value })} placeholder="default (선택)" /></label>
                    </div>
                  )}

                  <label className="dialogue-label">{line.type === "dialogue" ? "대사" : "서술문"}<textarea value={line.text} onChange={(event) => updateLine(line.id, { text: event.target.value })} placeholder={line.type === "dialogue" ? "캐릭터가 말할 내용을 입력하세요." : "장면을 설명하는 문장을 입력하세요."} /></label>
                  {!line.text.trim() && <p className="field-error">대사 또는 서술문은 비워둘 수 없어요.</p>}

                  <details className="clear-control">
                    <summary>장면에서 초상화 지우기 <small>선택</small></summary>
                    <div>{SLOTS.map((slot) => <button key={slot} className={line.clear.includes(slot) ? "selected" : ""} onClick={() => toggleClear(line.id, slot)}>{slot}</button>)}</div>
                  </details>
                </div>
              </article>
            ))}
          </div>

          <div className="add-row">
            <button onClick={() => addLine("dialogue")}><span>＋</span> 대화 추가</button>
            <button onClick={() => addLine("narration")}><span>＋</span> 내레이션 추가</button>
          </div>
        </div>

        <aside className="preview-panel">
          <div className="preview-heading">
            <div><span className="section-number">03</span><h2>JSON 미리보기</h2></div>
            <span className={`validity ${isValid ? "valid" : ""}`}><i /> {isValid ? "검증 완료" : "입력 확인"}</span>
          </div>
          <div className="code-window">
            <div className="code-top"><span>{slugify(conversationId, "conversation")}.json</span><button onClick={copyJson}>{copied ? "복사됨 ✓" : "복사"}</button></div>
            <pre><code>{json}</code></pre>
          </div>
          <button className="download" disabled={!isValid} onClick={downloadJson}><span>↓</span><div><b>JSON 파일 다운로드</b><small>UTF-8 · 게임에 바로 사용 가능</small></div></button>
          <p className="privacy-note">입력한 내용은 서버에 저장되지 않고 이 브라우저에서만 처리됩니다.</p>

          <div className="guide-card" id="guide">
            <div className="guide-title"><span>✓</span><div><b>가이드 규칙 반영</b><small>DialogueController 기준</small></div></div>
            <ul>
              <li><span>text</span> 모든 줄에 필수</li>
              <li><span>slot</span> Left · CenterLeft · CenterRight · Right</li>
              <li><span>expression</span> 생략 시 default</li>
              <li><span>clear</span> 퇴장할 때만 선택</li>
            </ul>
          </div>
        </aside>
      </section>

      <footer><span>대화 공방</span><p>이야기에 집중할 수 있도록, 형식은 도구가 책임집니다.</p></footer>
    </main>
  );
}
