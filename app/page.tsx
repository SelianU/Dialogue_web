"use client";

import { ChangeEvent, KeyboardEvent, useMemo, useState } from "react";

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

type PortraitState = {
  characterId: string;
  speaker: string;
  expression: string;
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
  const [importMessage, setImportMessage] = useState("");
  const [previewMode, setPreviewMode] = useState<"game" | "json">("game");
  const [previewIndex, setPreviewIndex] = useState(0);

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
  const safePreviewIndex = Math.min(previewIndex, Math.max(lines.length - 1, 0));
  const currentPreviewLine = lines[safePreviewIndex];

  const previewState = useMemo(() => {
    const portraits: Partial<Record<Slot, PortraitState>> = {};
    const characterSlots = new Map<string, Slot>();
    const speakerCharacters = new Map<string, string>();
    let activeCharacterId = "";

    lines.slice(0, safePreviewIndex + 1).forEach((line, index) => {
      line.clear.forEach((slot) => delete portraits[slot]);
      if (line.type !== "dialogue") return;

      const speaker = line.speaker.trim();
      const characterId = line.characterId.trim() || speakerCharacters.get(speaker) || "";
      if (!characterId) return;
      if (speaker) speakerCharacters.set(speaker, characterId);
      if (index === safePreviewIndex) activeCharacterId = characterId;

      const previousSlot = characterSlots.get(characterId);
      const slot = line.slot || previousSlot;
      if (!slot) return;
      if (previousSlot && previousSlot !== slot && portraits[previousSlot]?.characterId === characterId) {
        delete portraits[previousSlot];
      }
      characterSlots.set(characterId, slot);
      const previousPortrait = portraits[slot]?.characterId === characterId ? portraits[slot] : undefined;
      portraits[slot] = {
        characterId,
        speaker: speaker || previousPortrait?.speaker || characterId,
        expression: line.expression.trim() || "default",
      };
    });

    return { portraits, activeCharacterId };
  }, [lines, safePreviewIndex]);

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

  async function importJson(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!window.confirm("현재 편집 중인 내용을 불러온 파일로 교체할까요?")) return;

    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== "object") throw new Error("JSON 오브젝트가 아닙니다.");
      const data = parsed as { conversationId?: unknown; lines?: unknown };
      if (typeof data.conversationId !== "string" || !data.conversationId.trim()) throw new Error("conversationId가 없습니다.");
      if (!Array.isArray(data.lines) || data.lines.length === 0) throw new Error("lines 배열이 비어 있습니다.");

      const imported = data.lines.map((raw, index): DialogueLine => {
        if (!raw || typeof raw !== "object") throw new Error(`${index + 1}번째 줄 형식이 올바르지 않습니다.`);
        const item = raw as Record<string, unknown>;
        if (typeof item.text !== "string") throw new Error(`${index + 1}번째 줄에 text가 없습니다.`);
        const validSlot = typeof item.slot === "string" && SLOTS.includes(item.slot as Slot) ? item.slot as Slot : "";
        const validClear = Array.isArray(item.clear) ? item.clear.filter((slot): slot is Slot => typeof slot === "string" && SLOTS.includes(slot as Slot)) : [];
        const isDialogue = [item.speaker, item.characterId, item.slot, item.expression].some((value) => typeof value === "string" && value.length > 0);
        return {
          id: index + 1,
          type: isDialogue ? "dialogue" : "narration",
          speaker: typeof item.speaker === "string" ? item.speaker : "",
          characterId: typeof item.characterId === "string" ? item.characterId : "",
          slot: validSlot,
          expression: typeof item.expression === "string" ? item.expression : "",
          text: item.text,
          clear: validClear,
        };
      });

      setConversationId(data.conversationId);
      setLines(imported);
      setNextId(imported.length + 1);
      setPreviewIndex(0);
      setImportMessage(`${file.name} · ${imported.length}줄을 불러왔습니다.`);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "파일을 읽을 수 없습니다.";
      setImportMessage(`불러오기 실패: ${reason}`);
    }
  }

  function movePreview(direction: -1 | 1) {
    setPreviewIndex((index) => Math.max(0, Math.min(lines.length - 1, index + direction)));
  }

  function handlePreviewKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowLeft") movePreview(-1);
    if (event.key === "ArrowRight" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      movePreview(1);
    }
  }

  return (
    <main>
      <header className="topbar">
        <a className="brand" href="#editor" aria-label="대화 JSON 편집기">
          <span className="brand-mark">D</span>
          <span>대화 JSON 편집기</span>
        </a>
        <span className="local-badge">LOCAL</span>
      </header>

      <section className="workspace" id="editor">
        <div className="editor-panel">
          <div className="section-heading">
            <div><h2>장면</h2></div>
            <div className="heading-actions">
              <input className="visually-hidden" id="dialogue-file" type="file" accept="application/json,.json" onChange={importJson} />
              <label className="text-button import-button" htmlFor="dialogue-file">↑ JSON 불러오기</label>
              <button className="text-button" onClick={() => setShowPaste((value) => !value)}>＋ 대본 붙여넣기</button>
            </div>
          </div>

          {importMessage && <div className={`import-message ${importMessage.startsWith("불러오기 실패") ? "error" : ""}`} role="status"><span>{importMessage.startsWith("불러오기 실패") ? "!" : "✓"}</span>{importMessage}<button onClick={() => setImportMessage("")} aria-label="알림 닫기">×</button></div>}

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
            <div><h2>대화 흐름</h2><span className="count-badge">{lines.length}줄</span></div>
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

                  <div className="line-main">
                    {line.type === "dialogue" && <input className="speaker-input" aria-label="화자 이름" value={line.speaker} onChange={(event) => updateLine(line.id, { speaker: event.target.value })} placeholder="화자" />}
                    <textarea aria-label={line.type === "dialogue" ? "대사" : "서술문"} value={line.text} onChange={(event) => updateLine(line.id, { text: event.target.value })} placeholder={line.type === "dialogue" ? "대사를 입력하세요." : "서술문을 입력하세요."} />
                  </div>
                  {!line.text.trim() && <p className="field-error">대사 또는 서술문은 비워둘 수 없어요.</p>}

                  <details className="line-options">
                    <summary>
                      상세 설정
                      <span>{[line.characterId, line.slot, line.expression, line.clear.length ? `clear ${line.clear.length}` : ""].filter(Boolean).join(" · ") || "없음"}</span>
                    </summary>
                    {line.type === "dialogue" && <div className="character-grid compact-grid">
                      <label>CHARACTER ID<input value={line.characterId} onChange={(event) => updateLine(line.id, { characterId: event.target.value })} placeholder="haemi" /></label>
                      <label>초상화 위치<select value={line.slot} onChange={(event) => updateLine(line.id, { slot: event.target.value as "" | Slot })}><option value="">이전 위치 유지</option>{SLOTS.map((slot) => <option key={slot}>{slot}</option>)}</select></label>
                      <label>표정<input value={line.expression} onChange={(event) => updateLine(line.id, { expression: event.target.value })} placeholder="default" /></label>
                    </div>}
                    <div className="clear-inline"><b>초상화 지우기</b>{SLOTS.map((slot) => <button key={slot} className={line.clear.includes(slot) ? "selected" : ""} onClick={() => toggleClear(line.id, slot)}>{slot}</button>)}</div>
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
            <div><h2>미리보기</h2></div>
            <span className={`validity ${isValid ? "valid" : ""}`}><i /> {isValid ? "검증 완료" : "입력 확인"}</span>
          </div>
          <div className="preview-tabs" role="tablist" aria-label="미리보기 형식">
            <button role="tab" aria-selected={previewMode === "game"} className={previewMode === "game" ? "active" : ""} onClick={() => setPreviewMode("game")}>대화창</button>
            <button role="tab" aria-selected={previewMode === "json"} className={previewMode === "json" ? "active" : ""} onClick={() => setPreviewMode("json")}>JSON</button>
          </div>

          {previewMode === "game" ? (
            <div className="game-preview-wrap">
              <div className="game-preview" tabIndex={0} onKeyDown={handlePreviewKey} aria-label="대화창 미리보기. 좌우 방향키로 대사를 이동할 수 있습니다.">
                <div className="scene-lights"><i /><i /><i /></div>
                <div className="scene-grid" />
                <div className="scene-label">LIVE PREVIEW <span>{conversationId || "UNTITLED"}</span></div>
                <div className="portraits">
                  {SLOTS.map((slot) => {
                    const portrait = previewState.portraits[slot];
                    const active = Boolean(portrait && previewState.activeCharacterId === portrait.characterId);
                    return <div className={`portrait-slot slot-${slot.toLowerCase()} ${portrait ? "occupied" : ""} ${active ? "speaking" : ""}`} key={slot}>
                      {portrait && <div className="portrait-card" style={{ "--portrait-hue": `${Array.from(portrait.characterId).reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360}` } as React.CSSProperties}>
                        <div className="portrait-head"><span>{portrait.speaker.slice(0, 1)}</span></div>
                        <div className="portrait-body" />
                        <small>{portrait.expression}</small>
                      </div>}
                    </div>;
                  })}
                </div>
                <div className={`dialogue-window ${currentPreviewLine?.type === "narration" ? "narration-window" : ""}`}>
                  {currentPreviewLine?.type === "dialogue" && currentPreviewLine.speaker.trim() && <div className="speaker-plate">{currentPreviewLine.speaker}</div>}
                  <p>{currentPreviewLine?.text || "대사가 없습니다."}</p>
                  <span className="advance-mark">▼</span>
                </div>
              </div>
              <div className="playback-controls">
                <button onClick={() => movePreview(-1)} disabled={safePreviewIndex === 0} aria-label="이전 대사">←</button>
                <div><b>{lines.length ? safePreviewIndex + 1 : 0}</b><span>/ {lines.length}</span><small>← → 방향키로 이동</small></div>
                <button onClick={() => movePreview(1)} disabled={!lines.length || safePreviewIndex === lines.length - 1} aria-label="다음 대사">→</button>
              </div>
            </div>
          ) : (
            <div className="code-window">
              <div className="code-top"><span>{slugify(conversationId, "conversation")}.json</span><button onClick={copyJson}>{copied ? "복사됨 ✓" : "복사"}</button></div>
              <pre><code>{json}</code></pre>
            </div>
          )}
          <button className="download" disabled={!isValid} onClick={downloadJson}><span>↓</span><div><b>JSON 파일 다운로드</b><small>UTF-8 · 게임에 바로 사용 가능</small></div></button>
        </aside>
      </section>
    </main>
  );
}
