
export type Notice =
  | { kind: "info" | "error"; text: string }
  /** 자동 복사가 막혔을 때 직접 복사할 주소 */
  | { kind: "copy"; url: string; isCode?: boolean };

export function NoticeBar({ notice, onClose }: { notice: Notice | null; onClose: () => void }) {
  return (
    // 화면 낭독기가 새 안내를 읽으려면 안내가 없을 때도 이 자리가 있어야 한다.
    <div role="status">
      {notice && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule bg-tint px-5 py-2.5 md:px-8">
          {notice.kind === "copy" ? (
            <label className="flex min-w-0 grow flex-wrap items-center gap-x-3 gap-y-1.5">
              {notice.isCode ? "코드를 선택해 복사하세요." : "이 주소를 직접 복사하세요."}
              <textarea
                rows={notice.isCode ? 5 : 1}
                readOnly
                autoFocus
                value={notice.url}
                onFocus={(event) => event.target.select()}
                className="min-w-0 grow basis-64 rounded-xs border border-control bg-paper p-2.5"
              />
            </label>
          ) : (
            <p className={`grow basis-0 ${notice.kind === "error" ? "font-bold text-pen" : ""}`}>{notice.text}</p>
          )}
          <button type="button" onClick={onClose} className="btn btn-plain">
            닫기
          </button>
        </div>
      )}
    </div>
  );
}
