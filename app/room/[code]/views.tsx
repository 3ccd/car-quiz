"use client";

import { useEffect, useRef, useState } from "react";
import { COOP_ALL_CORRECT_BONUS, correctCount, pointsForCorrect, maxScorePerRound, teamScore } from "@/lib/game";
import {
  HINT_MULTIPLIERS,
  MAX_HINTS,
  MAX_PLAYERS,
  QUESTION_MS,
  REACTIONS, REPLIES, isReply,
  ZOOM_LEVELS,
  type GameState,
  type Mode,
  type PhotoMode,
  type Player,
} from "@/lib/types";
import { SOLO_CODE, type useRoom } from "@/lib/useRoom";

type Room = ReturnType<typeof useRoom>;

const MODE_LABEL: Record<Mode, string> = { versus: "対戦", coop: "協力" };
const PHOTO_LABEL: Record<PhotoMode, string> = { zoom: "ズーム", mosaic: "モザイク" };
const MOSAIC_WIDTHS = [32, 48, 72] as const;
const REACTION_LABELS = ["いいね", "拍手", "笑い", "びっくり", "白熱","お祝い","ピース","怒り","激怒","力こぶ","絶叫","低評価","不満","笑顔"] as const;

function Reactions({ room }: { room: Room }) {
  if (room.isSolo) return null;
  const finished = room.game.phase === "finished";
  const reactions = Object.values(room.reactions);
  return (
    <div className="reaction-bar">
      {finished && <>
        <div className="reply-feed" role="status">
          {reactions.filter(r => isReply(r.emoji) && r.resultVersion === room.game.version).map(r =>
            <span key={r.playerId}><small>{r.name}</small> {r.emoji}</span>
          )}
        </div>
        <div className="quick-replies" role="group" aria-label="再戦の相談">
          {REPLIES.map(text => <button key={text} type="button" onClick={() => room.react(text)}>{text}</button>)}
        </div>
      </>}
      <div role="group" aria-label="リアクション" className="reaction-buttons">
        {REACTIONS.map((emoji, index) => (
          <button key={emoji} type="button" aria-label={REACTION_LABELS[index]} onClick={() => room.react(emoji)}>
            {emoji}
          </button>
        ))}
      </div>
      <div className="reaction-feed" role="status" aria-live="polite">
        {reactions.filter(r => !isReply(r.emoji)).map(({ playerId, emoji, name, stamp }) => (
          <span className="flying" key={playerId + stamp} style={{ left: (14 + stamp % 72) + "%" }}><b>{emoji}</b><small>{name}</small></span>
        ))}
      </div>
    </div>
  );
}
const ROUND_OPTIONS = [5, 10, 15];

function useNow(intervalMs = 200) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

function nameOf(game: GameState, players: Player[], id: string) {
  return players.find((p) => p.id === id)?.name ?? game.participants.find((p) => p.id === id)?.name ?? "?";
}

/* ---------------- ロビー ---------------- */

export function Lobby({ room, code }: { room: Room; code: string }) {
  const { players, isHost, me } = room;
  const [mode, setMode] = useState<Mode>(room.game.mode);
  const [photoMode, setPhotoMode] = useState<PhotoMode>(room.game.photoMode ?? "zoom");
  const [mono, setMono] = useState(room.game.mono ?? false);
  const [rounds, setRounds] = useState(room.game.totalRounds || 10);
  const [starting, setStarting] = useState(false);
  const [copied, setCopied] = useState(false);
  const solo = code === SOLO_CODE;
  const host = players[0];

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/room/${code}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* クリップボードが使えない環境では何もしない */
    }
  };

  return (
    <>
      {!solo && (
        <section className="panel">
          <div className="spread">
            <div>
              <div className="muted small">部屋コード</div>
              <div className="room-code">{code}</div>
            </div>
            <button onClick={copyLink}>{copied ? "コピーしました" : "招待リンクをコピー"}</button>
          </div>
          <p className="muted small">このコードを友達に伝えると、トップ画面から参加できます。</p>
        </section>
      )}

      <section className="panel">
        <h2>
          参加者 {players.length}/{solo ? 1 : MAX_PLAYERS}
        </h2>
        <ul className="players">
          {players.map((p) => (
            <li key={p.id}>
              <span>
                {p.name}
                {p.id === host?.id && !solo && <span className="tag">ホスト</span>}
                {p.id === me?.id && <span className="tag">あなた</span>}
              </span>
            </li>
          ))}
        </ul>
        <Reactions room={room} />
      </section>

      <section className="panel">
        <h2>ゲーム設定</h2>
        {isHost ? (
          <>
            {!solo && (
              <>
                <div className="label">モード</div>
                <div className="row">
                  {(["versus", "coop"] as Mode[]).map((m) => (
                    <button key={m} className="toggle" aria-pressed={mode === m} onClick={() => setMode(m)}>
                      {MODE_LABEL[m]}
                    </button>
                  ))}
                </div>
                <p className="muted small">
                  {mode === "versus"
                    ? "個人戦。早く正解するほどボーナス点が入ります。"
                    : "チーム戦。仲間の選択が見えます。ヒントはチームで共有され、全員正解でボーナスが入ります。"}
                </p>
              </>
            )}
            <div className="label">写真の出題形式</div>
            <div className="row">
              {(["zoom", "mosaic"] as const).map((value) => (
                <button key={value} className="toggle" aria-pressed={photoMode === value} onClick={() => setPhotoMode(value)}>
                  {PHOTO_LABEL[value]}
                </button>
              ))}
            </div>
            <p className="muted small">
              {photoMode === "mosaic" ? "車全体を粗いモザイクで表示します。ヒントで少しずつ鮮明になります。" : "車の一部を拡大して表示します。ヒントで少しずつ全体が見えます。"}
              得点は 100% → 75% → 50% → 30% と下がります。
            </p>
            <button className="toggle" aria-pressed={mono} onClick={() => setMono(!mono)}>白黒モード {mono ? "ON" : "OFF"}</button>
            <div className="label">問題数</div>
            <div className="row">
              {ROUND_OPTIONS.map((n) => (
                <button key={n} className="toggle" aria-pressed={rounds === n} onClick={() => setRounds(n)}>
                  {n}問
                </button>
              ))}
            </div>
            <div style={{ marginTop: 18 }}>
              <button
                className="primary"
                disabled={starting}
                onClick={async () => {
                  setStarting(true);
                  await room.start(solo ? "versus" : mode, rounds, photoMode, mono);
                  setStarting(false);
                }}
              >
                {starting ? "準備中…" : "スタート"}
              </button>
            </div>
          </>
        ) : (
          <p className="muted">ホスト({host?.name})がゲームを始めるのを待っています…</p>
        )}
      </section>
    </>
  );
}

/* ---------------- 出題と答え合わせ ---------------- */

function MosaicPhoto({ src, width }: { src: string; width: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const next = new Image();
    next.referrerPolicy = "no-referrer";
    next.onload = () => setImage(next);
    next.onerror = () => setFailed(true);
    next.src = src;
    return () => { next.onload = null; next.onerror = null; };
  }, [src]);

  useEffect(() => {
    const target = canvas.current;
    const context = target?.getContext("2d");
    if (!image || !target || !context) return;
    target.width = width;
    target.height = Math.max(1, Math.round(width * image.naturalHeight / image.naturalWidth));
    context.drawImage(image, 0, 0, target.width, target.height);
  }, [image, width]);

  return failed
    ? <p className="muted">写真を読み込めませんでした。</p>
    : <canvas className="mosaic-photo" ref={canvas} role="img" aria-label="モザイクをかけた車の写真" />;
}

export function QuestionView({ room }: { room: Room }) {
  const { game, me, players } = room;
  const q = game.questions[game.round];
  const now = useNow(50);
  useEffect(() => { window.scrollTo(0, 0); }, [game.round]);
  const [maker, setMaker] = useState<string | null>(null);
  const [model, setModel] = useState<string | null>(null);
  const [soloHints, setSoloHints] = useState(0);
  const [alternateFailed, setAlternateFailed] = useState(false);

  // 次の問題の写真を先に読み込んでおく
  useEffect(() => {
    const next = game.questions[game.round + 1];
    if (next) {
      const image = new Image();
      image.referrerPolicy = "no-referrer";
      image.src = game.photoMode === "mosaic" ? next.car.imageUrl : next.crop?.imageUrl ?? next.car.imageUrl;
    }
  }, [game.questions, game.round, game.photoMode]);

  if (!q) return null;

  const revealed = game.phase === "reveal";
  const isParticipant = !!me && game.participants.some((p) => p.id === me.id);
  const myAnswer = me ? game.answers[me.id] : undefined;
  const intro = !revealed && game.deadline - now > QUESTION_MS;
  const cue = game.deadline - now <= QUESTION_MS + 500 ? "GO!" : game.round === 0 ? "READY" : "NEXT";
  const locked = intro || now >= game.deadline || revealed || !!myAnswer || !isParticipant;
  const remain = Math.min(QUESTION_MS, Math.max(0, game.deadline - now));
  const coop = game.mode === "coop";
  const mosaic = game.photoMode === "mosaic";
  // 協力モードではヒントをチームで共有する
  const hints = coop ? game.teamHints ?? 0 : soloHints;
  const applyHint = () => (coop ? room.teamHint() : setSoloHints((h) => Math.min(MAX_HINTS, h + 1)));
  // 答え合わせ中と観戦中は全体を見せる
  const zoom = mosaic || revealed || !isParticipant ? 1 : ZOOM_LEVELS[hints];
  const canHint = !locked && hints < MAX_HINTS;
  const photo = mosaic || revealed || alternateFailed ? q.car.imageUrl : q.crop?.imageUrl ?? q.car.imageUrl;
  const mosaicWidth = mosaic && !revealed && isParticipant ? MOSAIC_WIDTHS[hints] : undefined;
  const focusX = alternateFailed ? 0.31 : q.focusX ?? 0.5;
  const focusY = alternateFailed ? 0.51 : q.focusY ?? 0.5;
  const center = (coordinate: number) => Math.max(1 - zoom, Math.min(0, 0.5 - coordinate * zoom)) * 100;

  const choose = (kind: "maker" | "model", value: string) => {
    if (locked) return;
    const nextMaker = kind === "maker" ? value : maker;
    const nextModel = kind === "model" ? value : model;
    setMaker(nextMaker);
    setModel(nextModel);
    room.select(nextMaker, nextModel);
  };

  // 協力モードで、各選択肢を選んでいる仲間の名前
  const matesOn = (kind: "maker" | "model", value: string) => {
    if (!coop) return [];
    return game.participants
      .filter((p) => p.id !== me?.id)
      .filter((p) => (game.answers[p.id] ?? game.selections[p.id])?.[kind] === value)
      .map((p) => p.name);
  };

  const choiceClass = (kind: "maker" | "model", value: string) => {
    if (!revealed) return "choice";
    const correct = kind === "maker" ? q.car.maker : q.car.model;
    const picked = (myAnswer?.[kind] ?? null) === value;
    if (value === correct) return "choice correct";
    if (picked) return "choice wrong";
    return "choice";
  };

  const renderChoices = (kind: "maker" | "model", options: string[], selected: string | null) => (
    <div className="choices">
      {options.map((opt) => {
        const mates = matesOn(kind, opt);
        const pressed = (myAnswer ? myAnswer[kind] : selected) === opt;
        return (
          <button
            key={opt}
            className={choiceClass(kind, opt)}
            aria-pressed={pressed}
            disabled={locked && !revealed}
            onClick={() => choose(kind, opt)}
          >
            {opt}
            {mates.length > 0 && (
              <div className="mates">
                {mates.map((n) => (
                  <span key={n} className="mate">
                    {n}
                  </span>
                ))}
              </div>
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <>
      {intro && <div className="round-cue" role="status">
        <small>第 {game.round + 1} 問 / {game.totalRounds}</small>
        <strong key={cue}>{cue}</strong>
      </div>}
      <div className="spread" style={{ marginTop: 12 }}>
        <strong>
          第{game.round + 1}問 / {game.totalRounds}
        </strong>
        <span className="muted small">
          {game.mono && "白黒 ・ "}{MODE_LABEL[game.mode]} ・ {PHOTO_LABEL[game.photoMode ?? "zoom"]}
          {!revealed && ` ・ 残り ${Math.ceil(remain / 1000)}秒`}
        </span>
      </div>

      <div className={`timer ${!revealed && remain < 5000 ? "low" : ""}`}>
        <div style={{ width: `${revealed ? 0 : (remain / QUESTION_MS) * 100}%` }} />
      </div>

      <div className="photo catalog-photo round-photo" data-mono={game.mono && !revealed}>
        {mosaicWidth !== undefined ? <MosaicPhoto src={photo} width={mosaicWidth} /> : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photo}
            alt="出題中の車の写真"
            referrerPolicy="no-referrer"
            onError={() => {
              if (photo !== q.car.imageUrl) setAlternateFailed(true);
            }}
            style={{
              transform: `translate(${center(focusX)}%, ${center(focusY)}%) scale(${zoom})`,
              transformOrigin: "0 0",
              objectFit: mosaic ? "contain" : undefined,
            }}
          />
        )}
        {!revealed && isParticipant && (
          <div className="hint-bar">
            {!locked && <span className="hint-rate">今正解なら <b>+{pointsForCorrect(game.mode, QUESTION_MS - remain, hints)}点</b></span>}
            <button className="hint-btn" disabled={!canHint} onClick={applyHint}>
              {hints < MAX_HINTS
                ? `ヒント：${mosaic ? "鮮明にする" : "縮小する"}（${Math.round(HINT_MULTIPLIERS[hints + 1] * 100)}%）`
                : mosaic ? "元の写真を表示中" : "全体を表示中"}
            </button>
          </div>
        )}
      </div>
      {revealed && <Credit q={q} />}

      {revealed && (
        <div className="panel">
          <div className="muted small">正解</div>
          <div className="answer-big">
            {q.car.maker} {q.car.model}
          </div>
        </div>
      )}

      {q.choices ? (
        <div className="choices paired-choices" role="group" aria-label="車種を選んで回答">
          {q.choices.map((choice) => {
            const pressed = myAnswer?.maker === choice.maker && myAnswer.model === choice.model;
            const mates = matesOn("model", choice.model);
            return (
              <button
                key={choice.model}
                type="button"
                className={choiceClass("model", choice.model)}
                aria-pressed={pressed}
                disabled={locked}
                onClick={() => {
                  if (!locked) room.answer(choice.maker, choice.model, hints);
                }}
              >
                <span className="choice-maker">{choice.maker}</span>
                <strong>{choice.model}</strong>
                {mates.length > 0 && (
                  <span className="mates">
                    {mates.map((name) => <span key={name} className="mate">{name}</span>)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <>
          <div className="label">メーカー</div>
          {renderChoices("maker", q.makerChoices, maker)}
          <div className="label">車名</div>
          {renderChoices("model", q.modelChoices, model)}
          {!locked && (
            <button className="primary" disabled={!maker || !model} onClick={() => room.answer(maker, model, hints)}>
              回答する
            </button>
          )}
        </>
      )}
      {!revealed && myAnswer && <p className="muted small" role="status">回答しました。ほかの人の回答を待っています…</p>}
      {!isParticipant && <p className="muted">観戦中です。次のゲームから参加できます。</p>}

      <Reactions room={room} />
      <section className="panel">
        <Scoreboard game={game} players={players} showRound={revealed} answeredOnly={!revealed} />
      </section>
    </>
  );
}

function Credit({ q }: { q: GameState["questions"][number] }) {
  const { credit, license, licenseUrl, sourceUrl } = q.car;
  if (!credit && !license && !sourceUrl) return null;
  return (
    <div className="credit">
      写真: {credit || "不明"}
      {license && (
        <>
          {" / "}
          {licenseUrl ? (
            <a href={licenseUrl} target="_blank" rel="noreferrer">
              {license}
            </a>
          ) : (
            license
          )}
        </>
      )}
      {sourceUrl && (
        <>
          {" / "}
          <a href={sourceUrl} target="_blank" rel="noreferrer">
            出典
          </a>
        </>
      )}
    </div>
  );
}

function Scoreboard({
  game,
  players,
  showRound,
  answeredOnly,
}: {
  game: GameState;
  players: Player[];
  showRound: boolean;
  answeredOnly: boolean;
}) {
  const coop = game.mode === "coop";
  const rows = [...game.participants].sort((a, b) => (coop ? 0 : (game.scores[b.id] ?? 0) - (game.scores[a.id] ?? 0)));
  return (
    <>
      {coop && (
        <div className="spread" style={{ marginBottom: 10 }}>
          <strong>チーム得点</strong>
          <span className="answer-big">{teamScore(game)}</span>
        </div>
      )}
      <div className="scoreboard">
        {rows.map((p, i) => {
          const r = game.results[p.id];
          const correct = game.phase === "finished" ? correctCount(game, p.id) : null;
          const online = players.some((x) => x.id === p.id);
          return (
            <div className="score-row" key={p.id}>
              <span className="muted">{coop ? "・" : `${i + 1}`}</span>
              <span>
                {nameOf(game, players, p.id)}
                {!online && <span className="tag">退出</span>}
                {answeredOnly && game.answers[p.id] && <span className="tag">回答済み</span>}
              </span>
              <span>
                {correct !== null && <span className="badge ok">{correct}/{game.totalRounds}問正解</span>}
                {showRound && r && (
                  <>
                    <span className={r.correct ? "badge ok" : "badge ng"}>{r.correct ? "正解" : game.answers[p.id] ? "不正解" : "未回答"}</span>{" "}
                    {r.hints > 0 && <span className="tag">ヒント{r.hints}</span>}{" "}
                    <span className="delta">+{r.points}</span>
                  </>
                )}
              </span>
              <span className="pts">{game.scores[p.id] ?? 0}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}

/* ---------------- 結果 ---------------- */

function AnswerReview({ game, players, playerId }: { game: GameState; players: Player[]; playerId: string }) {
  const history = game.review;
  if (!history || !Object.keys(history).length) return null;

  return (
    <section className="panel">
      <h2>問題ごとの答え合わせ</h2>
      <p className="muted small">メーカーと車名の両方が合っていると1問正解です。</p>
      {game.participants.map((player) => {
        const correct = correctCount(game, player.id);
        return (
          <details key={player.id} className="answer-review" open={player.id === playerId || game.participants.length === 1}>
            <summary>
              {nameOf(game, players, player.id)}{correct !== null && ` ・ ${correct}/${game.totalRounds}問正解`}
            </summary>
            <ol>
              {game.questions.map((question, index) => {
                const answer = history[index]?.[player.id];
                if (!answer) return null;
                const unanswered = answer.maker === null && answer.model === null;
                const right = answer.correct;
                return (
                  <li key={question.car.id}>
                    <strong>{question.car.maker} {question.car.model}</strong>{" "}
                    <span className={`badge ${right ? "ok" : "ng"}`}>
                      {right ? "正解" : unanswered ? "未回答" : "不正解"}
                    </span>
                    {!right && !unanswered && (
                      <div className="muted small">回答：{answer.maker ?? "未選択"} {answer.model ?? "未選択"}</div>
                    )}
                  </li>
                );
              })}
            </ol>
          </details>
        );
      })}
    </section>
  );
}

export function Finished({ room }: { room: Room }) {
  const { game, players, isHost, me } = room;
  const coop = game.mode === "coop";
  useEffect(() => { window.scrollTo(0, 0); }, []);
  const sorted = [...game.participants].sort((a, b) => (game.scores[b.id] ?? 0) - (game.scores[a.id] ?? 0));
  const winner = sorted[0];
  const max =
    maxScorePerRound(game.mode) * game.totalRounds * game.participants.length +
    (coop ? COOP_ALL_CORRECT_BONUS * game.totalRounds : 0);

  return (
    <>
      <h1>結果発表</h1>
      <section className="panel">
        {coop ? (
          <>
            <div className="muted small">チーム得点</div>
            <div className="room-code" style={{ letterSpacing: 0 }}>
              {teamScore(game)}
            </div>
            <p className="muted small">
              満点 {max} 点 ・ 全員正解ボーナス {game.coopBonus} 点を獲得
            </p>
          </>
        ) : (
          game.participants.length > 1 &&
          winner && (
            <p className="answer-big">🏆 {nameOf(game, players, winner.id)} の勝ち!</p>
          )
        )}
        <Scoreboard game={game} players={players} showRound={false} answeredOnly={false} />
        <Reactions room={room} />
      </section>
      <AnswerReview game={game} players={players} playerId={me.id} />
      <section className="panel row">
        {isHost ? (
          <>
            <button className="primary" onClick={() => room.start(game.mode, game.totalRounds, game.photoMode, game.mono)}>
              同じ設定でもう一度
            </button>
            <button onClick={room.toLobby}>設定を変える</button>
          </>
        ) : (
          <p className="muted">ホストが次のゲームを始めるのを待っています…</p>
        )}
      </section>
    </>
  );
}
