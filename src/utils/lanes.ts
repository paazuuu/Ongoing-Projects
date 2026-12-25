export interface LaneInput {
  start: number; // 開始列（0始まり）
  end: number; // 終了列（その列を含む）
}

/** 重なる帯を縦に積むための段を決める。長い帯・早い帯を上に置く */
export const assignLanes = <T extends LaneInput>(items: T[]): { items: (T & { lane: number })[]; laneCount: number } => {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const laneEnds: number[] = [];
  const placed = sorted.map((item) => {
    let lane = laneEnds.findIndex((end) => end < item.start);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = item.end;
    return { ...item, lane };
  });
  return { items: placed, laneCount: laneEnds.length };
};
